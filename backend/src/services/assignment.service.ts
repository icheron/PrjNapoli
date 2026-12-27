import crypto from 'crypto';
import { memoryStore } from '../db/datastore.js';
import { PostgresSync } from '../db/postgres-sync.js';
import { AssignmentPriority, AssignmentStatus, AssessmentClientStatus, ScoringWorkflowStatus, UserRole, UserStatus } from '../common/types.js';
import { BadRequestError, NotFoundError, ForbiddenError, ConflictError } from '../common/errors.js';
import { AuditService } from './audit.service.js';

export interface AssignmentRecord {
  id: string;
  clientId: string;
  testVersionId: string;
  groupId: string | null;
  assignedById: string;
  priority: AssignmentPriority;
  dueDate: Date | null;
  status: AssignmentStatus;
  assignedAt: Date;
  completedAt: Date | null;
}

export class AssignmentService {
  /**
   * Assigns a test version to an individual client
   */
  public static async assignToClient(
    actor: { id: string; role: UserRole },
    params: {
      clientId: string;
      testVersionId: string;
      dueDate?: Date;
      priority?: AssignmentPriority;
      groupId?: string;
    }
  ): Promise<AssignmentRecord> {
    if (actor.role !== UserRole.SUPER_ADMIN && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Only Administrators can assign assessments');
    }

    const client = memoryStore.users.get(params.clientId);
    if (!client || client.role !== UserRole.CLIENT) {
      throw new NotFoundError('Client account not found');
    }

    if (client.status !== UserStatus.ACTIVE) {
      throw new BadRequestError('Cannot assign assessment to inactive client');
    }

    const testVersion = memoryStore.testVersions.get(params.testVersionId);
    if (!testVersion) {
      throw new NotFoundError('Test version not found');
    }

    if (!testVersion.isImmutable) {
      throw new BadRequestError('Only published test versions can be assigned');
    }

    // Check duplicate active assignment
    const existingActive = Array.from(memoryStore.testAssignments.values()).find(
      a =>
        a.clientId === params.clientId &&
        a.testVersionId === params.testVersionId &&
        (a.status === AssignmentStatus.PENDING || a.status === AssignmentStatus.IN_PROGRESS)
    );

    if (existingActive) {
      throw new ConflictError(
        'Client already has an active pending or in-progress assignment for this test version. Cancel or complete the existing attempt first.'
      );
    }

    const assignment: AssignmentRecord = {
      id: crypto.randomUUID(),
      clientId: params.clientId,
      testVersionId: params.testVersionId,
      groupId: params.groupId || null,
      assignedById: actor.id,
      priority: params.priority || AssignmentPriority.NORMAL,
      dueDate: params.dueDate || null,
      status: AssignmentStatus.PENDING,
      assignedAt: new Date(),
      completedAt: null
    };

    memoryStore.testAssignments.set(assignment.id, assignment);
    await PostgresSync.saveAssignment(assignment);

    // Instantiate corresponding assessment attempt
    const attempt = {
      id: crypto.randomUUID(),
      assignmentId: assignment.id,
      clientId: params.clientId,
      testVersionId: params.testVersionId,
      assessmentStatus: AssessmentClientStatus.NEW,
      scoringStatus: ScoringWorkflowStatus.PENDING_SCORING,
      currentSectionIndex: 0,
      currentPageIndex: 0,
      startedAt: null,
      submittedAt: null,
      lastSavedAt: new Date(),
      isLocked: false,
      ipAddress: null
    };

    memoryStore.assessmentAttempts.set(attempt.id, attempt);
    await PostgresSync.saveAttempt(attempt);

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'ASSIGNMENT_CREATE_INDIVIDUAL',
      targetType: 'TestAssignment',
      targetId: assignment.id,
      metadata: {
        clientId: params.clientId,
        testVersionId: params.testVersionId,
        priority: assignment.priority,
        dueDate: assignment.dueDate
      }
    });

    return assignment;
  }

  /**
   * Assigns a test version to an entire group:
   * "Group assignment must create individual client assignments.
   * A group assignment must not be represented by one shared assessment record."
   */
  public static async assignToGroup(
    actor: { id: string; role: UserRole },
    params: {
      groupId: string;
      testVersionId: string;
      dueDate?: Date;
      priority?: AssignmentPriority;
    }
  ): Promise<{ createdCount: number; skippedCount: number; assignments: AssignmentRecord[] }> {
    const group = memoryStore.groups.get(params.groupId);
    if (!group) throw new NotFoundError('Group not found');

    const members = Array.from(memoryStore.groupMembers.values()).filter(m => m.groupId === params.groupId);

    const created: AssignmentRecord[] = [];
    let skipped = 0;

    for (const member of members) {
      try {
        const assignment = await this.assignToClient(actor, {
          clientId: member.userId,
          testVersionId: params.testVersionId,
          dueDate: params.dueDate,
          priority: params.priority,
          groupId: params.groupId
        });
        created.push(assignment);
      } catch (err: any) {
        if (err instanceof ConflictError) {
          skipped += 1; // Duplicate active assignment avoided
        } else {
          throw err;
        }
      }
    }

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'ASSIGNMENT_CREATE_GROUP',
      targetType: 'Group',
      targetId: params.groupId,
      metadata: {
        groupCode: group.code,
        createdCount: created.length,
        skippedDuplicates: skipped
      }
    });

    return { createdCount: created.length, skippedCount: skipped, assignments: created };
  }

  /**
   * Cancels an assignment
   */
  public static async cancelAssignment(actor: { id: string; role: UserRole }, assignmentId: string): Promise<void> {
    const assignment = memoryStore.testAssignments.get(assignmentId);
    if (!assignment) throw new NotFoundError('Assignment not found');

    if (assignment.status === AssignmentStatus.COMPLETED) {
      throw new BadRequestError('Cannot cancel a completed assignment');
    }

    assignment.status = AssignmentStatus.CANCELLED;
    await PostgresSync.saveAssignment(assignment);

    const attempt = Array.from(memoryStore.assessmentAttempts.values()).find(a => a.assignmentId === assignmentId);
    if (attempt) {
      attempt.isLocked = true;
      await PostgresSync.saveAttempt(attempt);
    }

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'ASSIGNMENT_CANCEL',
      targetType: 'TestAssignment',
      targetId: assignment.id
    });
  }
}
