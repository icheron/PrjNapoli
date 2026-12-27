import { memoryStore } from '../db/datastore.js';
import { PostgresSync } from '../db/postgres-sync.js';
import { AssessmentClientStatus, ScoringWorkflowStatus, AssignmentStatus, UserRole } from '../common/types.js';
import { BadRequestError, NotFoundError, ForbiddenError, ConflictError } from '../common/errors.js';
import { AuditService } from './audit.service.js';
import { TestEngineService } from './test-engine.service.js';
import { ScoringService } from './scoring.service.js';

export class AssessmentRunnerService {
  /**
   * Retrieves active assessments for a client
   * Enforces strict horizontal isolation: clients can ONLY see their own records.
   */
  public static getClientAssessments(clientId: string): any[] {
    const attempts = Array.from(memoryStore.assessmentAttempts.values()).filter(a => a.clientId === clientId);

    return attempts.map(attempt => {
      const assignment = memoryStore.testAssignments.get(attempt.assignmentId);
      const testVersion = memoryStore.testVersions.get(attempt.testVersionId);
      const testDef = testVersion ? memoryStore.testDefinitions.get(testVersion.testDefinitionId) : null;

      return {
        attemptId: attempt.id,
        assignmentId: attempt.assignmentId,
        testCode: testDef?.code,
        testName: testVersion?.schemaJson.test.name,
        testVersion: testVersion?.versionString,
        category: testDef?.category,
        estimatedMinutes: testVersion?.schemaJson.test.estimated_minutes,
        assessmentStatus: attempt.assessmentStatus,
        scoringStatus: attempt.scoringStatus,
        priority: assignment?.priority,
        dueDate: assignment?.dueDate,
        lastSavedAt: attempt.lastSavedAt,
        isLocked: attempt.isLocked
      };
    });
  }

  /**
   * Loads an assessment for a client to take or resume
   */
  public static loadAssessment(clientId: string, attemptId: string): any {
    const attempt = memoryStore.assessmentAttempts.get(attemptId);
    if (!attempt) throw new NotFoundError('Assessment attempt not found');

    if (attempt.clientId !== clientId) {
      throw new ForbiddenError('Unauthorized: You can only access your own assessments');
    }

    const testVersion = memoryStore.testVersions.get(attempt.testVersionId);
    if (!testVersion) throw new NotFoundError('Test definition version not found');

    // Retrieve saved answers
    const answersMap: Record<string, any> = {};
    for (const ans of memoryStore.assessmentAnswers.values()) {
      if (ans.attemptId === attemptId) {
        answersMap[ans.questionId] = ans.answerValue;
      }
    }

    // If NEW, transition to IN_PROGRESS
    if (attempt.assessmentStatus === AssessmentClientStatus.NEW) {
      attempt.assessmentStatus = AssessmentClientStatus.IN_PROGRESS;
      attempt.startedAt = new Date();
      void PostgresSync.saveAttempt(attempt).catch(() => {});

      const assignment = memoryStore.testAssignments.get(attempt.assignmentId);
      if (assignment) {
        assignment.status = AssignmentStatus.IN_PROGRESS;
        void PostgresSync.saveAssignment(assignment).catch(() => {});
      }
    }

    return {
      attemptId: attempt.id,
      testVersion: testVersion.versionString,
      assessmentStatus: attempt.assessmentStatus,
      isLocked: attempt.isLocked,
      testSchema: testVersion.schemaJson,
      savedAnswers: answersMap,
      currentSectionIndex: attempt.currentSectionIndex,
      currentPageIndex: attempt.currentPageIndex,
      lastSavedAt: attempt.lastSavedAt
    };
  }

  /**
   * Autosaves answers with server-side persistence and idempotency
   */
  public static async autosaveAnswers(
    clientId: string,
    attemptId: string,
    answers: Record<string, any>,
    pageState?: { currentSectionIndex?: number; currentPageIndex?: number }
  ): Promise<{ savedCount: number; lastSavedAt: Date }> {
    const attempt = memoryStore.assessmentAttempts.get(attemptId);
    if (!attempt) throw new NotFoundError('Assessment attempt not found');

    if (attempt.clientId !== clientId) {
      throw new ForbiddenError('Unauthorized: You can only modify your own assessments');
    }

    if (attempt.isLocked || attempt.assessmentStatus === AssessmentClientStatus.COMPLETED) {
      throw new ConflictError('Cannot autosave: This assessment has already been submitted and locked');
    }

    let savedCount = 0;
    const now = new Date();

    for (const [qId, val] of Object.entries(answers)) {
      const key = `${attemptId}:${qId}`;
      const existing = memoryStore.assessmentAnswers.get(key);

      if (existing) {
        existing.answerValue = val;
        existing.revision += 1;
        existing.updatedAt = now;
        await PostgresSync.saveAnswer(existing);
      } else {
        const answer = {
          id: `${attemptId}_${qId}`,
          attemptId,
          questionId: qId,
          sectionId: '',
          answerValue: val,
          revision: 1,
          createdAt: now,
          updatedAt: now
        };
        memoryStore.assessmentAnswers.set(key, answer);
        await PostgresSync.saveAnswer(answer);
      }
      savedCount += 1;
    }

    if (pageState) {
      if (pageState.currentSectionIndex !== undefined) attempt.currentSectionIndex = pageState.currentSectionIndex;
      if (pageState.currentPageIndex !== undefined) attempt.currentPageIndex = pageState.currentPageIndex;
    }

    attempt.lastSavedAt = now;
    await PostgresSync.saveAttempt(attempt);

    return { savedCount, lastSavedAt: now };
  }

  /**
   * Final submission:
   * 1. Validates all mandatory, visible questions.
   * 2. Locks answers permanently against client modification.
   * 3. Sets assessment status = COMPLETED.
   * 4. Queues or triggers scoring workflow (scoring status = PENDING_SCORING).
   */
  public static async submitAssessment(
    clientId: string,
    attemptId: string,
    ipAddress?: string
  ): Promise<{ attemptId: string; status: AssessmentClientStatus; scoringStatus: ScoringWorkflowStatus }> {
    const attempt = memoryStore.assessmentAttempts.get(attemptId);
    if (!attempt) throw new NotFoundError('Assessment attempt not found');

    if (attempt.clientId !== clientId) {
      throw new ForbiddenError('Unauthorized: You can only submit your own assessments');
    }

    if (attempt.isLocked || attempt.assessmentStatus === AssessmentClientStatus.COMPLETED) {
      throw new ConflictError('This assessment has already been submitted');
    }

    const testVersion = memoryStore.testVersions.get(attempt.testVersionId);
    if (!testVersion) throw new NotFoundError('Test definition not found');

    // Collect current answers
    const currentAnswers: Record<string, any> = {};
    for (const ans of memoryStore.assessmentAnswers.values()) {
      if (ans.attemptId === attemptId) {
        currentAnswers[ans.questionId] = ans.answerValue;
      }
    }

    // Validate all mandatory questions considering declarative visibility rules
    const missingQuestions: string[] = [];
    const schema = testVersion.schemaJson;

    for (const section of schema.sections) {
      const sectionVisible = TestEngineService.evaluateRule(section.visibility_rule, currentAnswers);
      if (!sectionVisible) continue;

      for (const q of section.questions) {
        const questionVisible = TestEngineService.evaluateRule(q.visibility_rule, currentAnswers);
        if (!questionVisible) continue;

        if (q.required) {
          const ans = currentAnswers[q.id];
          if (ans === undefined || ans === null || ans === '' || (Array.isArray(ans) && ans.length === 0)) {
            missingQuestions.push(q.id);
          }
        }
      }
    }

    if (missingQuestions.length > 0) {
      throw new BadRequestError(`Please answer all mandatory questions before submitting: ${missingQuestions.join(', ')}`, {
        missingQuestions
      });
    }

    // Lock and finalize
    const now = new Date();
    attempt.assessmentStatus = AssessmentClientStatus.COMPLETED;
    attempt.scoringStatus = ScoringWorkflowStatus.PENDING_SCORING;
    attempt.submittedAt = now;
    attempt.isLocked = true;
    attempt.ipAddress = ipAddress || null;
    await PostgresSync.saveAttempt(attempt);

    const assignment = memoryStore.testAssignments.get(attempt.assignmentId);
    if (assignment) {
      assignment.status = AssignmentStatus.COMPLETED;
      assignment.completedAt = now;
      await PostgresSync.saveAssignment(assignment);
    }

    await AuditService.log({
      userId: clientId,
      role: UserRole.CLIENT,
      action: 'ASSESSMENT_SUBMIT',
      targetType: 'AssessmentAttempt',
      targetId: attempt.id,
      ipAddress,
      metadata: { answerCount: Object.keys(currentAnswers).length }
    });

    // Automatically trigger deterministic scoring calculation if scoring configuration exists
    await ScoringService.processSubmission(attempt.id);

    return {
      attemptId: attempt.id,
      status: attempt.assessmentStatus,
      scoringStatus: attempt.scoringStatus
    };
  }
}
