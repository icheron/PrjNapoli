import { memoryStore } from '../db/datastore.js';
import { UserRole, UserStatus, AssessmentClientStatus, ScoringWorkflowStatus } from '../common/types.js';

export class AnalyticsService {
  /**
   * Computes authoritative global executive dashboard metrics
   */
  public static getGlobalOverview(): any {
    const users = Array.from(memoryStore.users.values());
    const clients = users.filter(u => u.role === UserRole.CLIENT);
    const activeClients = clients.filter(u => u.status === UserStatus.ACTIVE);
    const inactiveClients = clients.filter(u => u.status !== UserStatus.ACTIVE);

    const groups = Array.from(memoryStore.groups.values());
    const publishedTests = Array.from(memoryStore.testVersions.values()).filter(v => v.isImmutable);
    const assignments = Array.from(memoryStore.testAssignments.values());
    const attempts = Array.from(memoryStore.assessmentAttempts.values());

    const newAssessments = attempts.filter(a => a.assessmentStatus === AssessmentClientStatus.NEW).length;
    const inProgressAssessments = attempts.filter(a => a.assessmentStatus === AssessmentClientStatus.IN_PROGRESS).length;
    const completedAssessments = attempts.filter(a => a.assessmentStatus === AssessmentClientStatus.COMPLETED).length;

    const pendingScoring = attempts.filter(a => a.scoringStatus === ScoringWorkflowStatus.PENDING_SCORING).length;
    const scoringStartedOrInProgress = attempts.filter(
      a => a.scoringStatus === ScoringWorkflowStatus.STARTED || a.scoringStatus === ScoringWorkflowStatus.IN_PROGRESS
    ).length;
    const scoringDone = attempts.filter(a => a.scoringStatus === ScoringWorkflowStatus.DONE).length;

    const now = new Date();
    const overdueAssessments = assignments.filter(
      a => a.dueDate && a.dueDate < now && a.status !== 'COMPLETED' && a.status !== 'CANCELLED'
    ).length;

    const totalAttempts = attempts.length;
    const completionRate = totalAttempts > 0 ? Math.round((completedAssessments / totalAttempts) * 100) : 0;

    // Workload per scoring professional
    const scorers = users.filter(u => u.role === UserRole.SCORING_PROFESSIONAL);
    const scorerWorkload = scorers.map(s => {
      const activeCount = Array.from(memoryStore.scoringRecords.values()).filter(
        r => r.scorerId === s.id && !r.isApproved
      ).length;
      return {
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
        email: s.email,
        activeTasks: activeCount
      };
    });

    // Breakdown per test
    const testBreakdown = publishedTests.map(v => {
      const versionAttempts = attempts.filter(a => a.testVersionId === v.id);
      const done = versionAttempts.filter(a => a.assessmentStatus === AssessmentClientStatus.COMPLETED).length;
      return {
        testId: v.id,
        code: v.schemaJson.test.code,
        name: v.schemaJson.test.name.en,
        version: v.versionString,
        total: versionAttempts.length,
        completed: done
      };
    });

    // Breakdown per group
    const groupBreakdown = groups.map(g => {
      const groupAssignments = assignments.filter(a => a.groupId === g.id);
      const groupCompleted = groupAssignments.filter(a => a.status === 'COMPLETED').length;
      return {
        groupId: g.id,
        code: g.code,
        name: g.name,
        total: groupAssignments.length,
        completed: groupCompleted,
        completionRate: groupAssignments.length > 0 ? Math.round((groupCompleted / groupAssignments.length) * 100) : 0
      };
    });

    return {
      totalRegisteredClients: clients.length,
      activeClients: activeClients.length,
      inactiveClients: inactiveClients.length,
      totalGroups: groups.length,
      totalPublishedTests: publishedTests.length,
      totalAssignments: assignments.length,
      newAssessments,
      inProgressAssessments,
      completedAssessments,
      completionRate,
      pendingScoring,
      scoringStartedOrInProgress,
      scoringDone,
      overdueAssessments,
      scorerWorkload,
      testBreakdown,
      groupBreakdown
    };
  }

  /**
   * Scoring Professional queue and workload metrics
   */
  public static getScoringQueue(scorerId?: string): any {
    const attempts = Array.from(memoryStore.assessmentAttempts.values()).filter(
      a => a.assessmentStatus === AssessmentClientStatus.COMPLETED
    );

    return attempts.map(att => {
      const testVersion = memoryStore.testVersions.get(att.testVersionId);
      const client = memoryStore.users.get(att.clientId);
      const record = memoryStore.scoringRecords.get(att.id);

      return {
        attemptId: att.id,
        testCode: testVersion?.schemaJson.test.code,
        testName: testVersion?.schemaJson.test.name.en,
        clientIdentifier: client?.username || client?.id.slice(0, 8),
        submittedAt: att.submittedAt,
        scoringStatus: att.scoringStatus,
        assignedScorerId: record?.scorerId,
        isApproved: record?.isApproved || false
      };
    });
  }
}
