import { Prisma, PrismaClient } from '@prisma/client';
import { memoryStore, getPrismaClient, setPostgresActive, AuditEventRecord } from './datastore.js';
import { AuditStatus } from '../common/types.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeNullableUserId(id: string | null | undefined): string | null {
  if (!id) return null;
  return UUID_REGEX.test(id) ? id : null;
}

function toJsonValue(value: any): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput {
  if (value === undefined || value === null) {
    return Prisma.JsonNull;
  }
  return JSON.parse(JSON.stringify(value));
}

function toRequiredJsonValue(value: any): Prisma.InputJsonValue {
  if (value === undefined || value === null) {
    return {};
  }
  return JSON.parse(JSON.stringify(value));
}

export class PostgresSync {
  private static connected = false;
  private static mode: 'postgres' | 'local-file' | 'memory' = 'memory';
  private static writeQueue: Promise<void> = Promise.resolve();

  public static isConnected(): boolean {
    return this.connected;
  }

  public static getMode(): 'postgres' | 'local-file' | 'memory' {
    return this.mode;
  }

  /**
   * Connects to PostgreSQL via Prisma and hydrates the runtime store.
   * - In `test` mode: never connects (keeps Vitest unit/e2e tests isolated & fast).
   * - In `production` mode: throws if PostgreSQL is unreachable (never silently lose data).
   * - In `development` mode: falls back to local JSON file if PostgreSQL is not running.
   */
  public static async initialize(): Promise<void> {
    if (process.env.NODE_ENV === 'test') {
      this.connected = false;
      this.mode = 'memory';
      return;
    }

    const prisma = getPrismaClient();
    try {
      await prisma.$connect();
      await prisma.$queryRaw`SELECT 1`;
      this.connected = true;
      this.mode = 'postgres';
      setPostgresActive(true);
      await this.hydrateFromDatabase(prisma);
      console.log('[Database] Connected to PostgreSQL via Prisma and hydrated application state.');
    } catch (err: any) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error(`[Database] Failed to connect to PostgreSQL in production: ${err?.message || err}`);
      }
      this.connected = false;
      this.mode = 'local-file';
      setPostgresActive(false);
      console.warn(`[Database] PostgreSQL unavailable in development (${err?.message || err}). Falling back to .local_db.json.`);
    }
  }

  /**
   * Disconnects gracefully after flushing queued writes.
   */
  public static async shutdown(): Promise<void> {
    await this.flush();
    if (this.connected) {
      await getPrismaClient().$disconnect();
      this.connected = false;
      setPostgresActive(false);
      console.log('[Database] Disconnected from PostgreSQL cleanly.');
    }
  }

  /**
   * Waits for all queued Prisma writes to finish.
   */
  public static async flush(): Promise<void> {
    await this.writeQueue;
  }

  /**
   * Queues a write operation sequentially to preserve FK ordering and audit chain sequence.
   */
  private static enqueue(label: string, op: (prisma: PrismaClient) => Promise<void>): Promise<void> {
    if (!this.connected) return Promise.resolve();

    const prisma = getPrismaClient();
    const run = this.writeQueue.then(async () => {
      try {
        await op(prisma);
      } catch (err: any) {
        console.error(`[Database] Failed to persist ${label}:`, err?.message || err);
        throw err;
      }
    });

    // Keep the shared queue alive even if an individual write rejects.
    this.writeQueue = run.catch(() => {});
    return run;
  }

  /**
   * Loads all persisted records from PostgreSQL into memoryStore preserving exact keys and types.
   */
  public static async hydrateFromDatabase(prisma: PrismaClient = getPrismaClient()): Promise<void> {
    const [
      users,
      sessions,
      twoFactorSettings,
      groups,
      groupMembers,
      testDefinitions,
      testVersions,
      scoringDefinitions,
      testAssignments,
      assessmentAttempts,
      assessmentAnswers,
      assessmentStatusHistory,
      scoringRecords,
      resultAccessPolicies,
      resultReports,
      auditEvents,
      notifications,
      systemSettings
    ] = await Promise.all([
      prisma.user.findMany(),
      prisma.session.findMany(),
      prisma.twoFactorSetting.findMany(),
      prisma.group.findMany(),
      prisma.groupMember.findMany(),
      prisma.testDefinition.findMany(),
      prisma.testVersion.findMany(),
      prisma.scoringDefinition.findMany(),
      prisma.testAssignment.findMany(),
      prisma.assessmentAttempt.findMany(),
      prisma.assessmentAnswer.findMany(),
      prisma.assessmentStatusHistory.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.scoringRecord.findMany(),
      prisma.resultAccessPolicy.findMany(),
      prisma.resultReport.findMany(),
      prisma.auditEvent.findMany({ orderBy: { sequenceNumber: 'asc' } }),
      prisma.notification.findMany(),
      prisma.systemSetting.findMany()
    ]);

    memoryStore.clear();

    for (const u of users) memoryStore.users.set(u.id, u);
    for (const s of sessions) memoryStore.sessions.set(s.id, s);
    for (const tf of twoFactorSettings) memoryStore.twoFactorSettings.set(tf.userId, tf);
    for (const g of groups) memoryStore.groups.set(g.id, g);
    for (const gm of groupMembers) memoryStore.groupMembers.set(`${gm.groupId}:${gm.userId}`, gm);
    for (const td of testDefinitions) memoryStore.testDefinitions.set(td.id, td);
    for (const tv of testVersions) memoryStore.testVersions.set(tv.id, tv);
    for (const sd of scoringDefinitions) memoryStore.scoringDefinitions.set(sd.testVersionId, sd);
    for (const ta of testAssignments) memoryStore.testAssignments.set(ta.id, ta);
    for (const aa of assessmentAttempts) memoryStore.assessmentAttempts.set(aa.id, aa);
    for (const ans of assessmentAnswers) memoryStore.assessmentAnswers.set(`${ans.attemptId}:${ans.questionId}`, ans);
    memoryStore.assessmentStatusHistory = assessmentStatusHistory;
    for (const sr of scoringRecords) memoryStore.scoringRecords.set(sr.attemptId, sr);
    for (const rp of resultAccessPolicies) memoryStore.resultAccessPolicies.set(rp.id, rp);
    for (const rr of resultReports) memoryStore.resultReports.set(rr.id, rr);

    let maxSeq = 0;
    memoryStore.auditEvents = auditEvents.map((e): AuditEventRecord => {
      const seqNum = Number(e.sequenceNumber);
      if (seqNum > maxSeq) maxSeq = seqNum;
      return {
        id: e.id,
        sequenceNumber: seqNum,
        userId: e.userId,
        role: e.role,
        action: e.action,
        targetType: e.targetType,
        targetId: e.targetId,
        ipAddress: e.ipAddress,
        correlationId: e.correlationId,
        metadata: e.metadata,
        status: e.status as AuditStatus,
        prevHash: e.prevHash,
        currentHash: e.currentHash,
        createdAt: e.createdAt
      };
    });
    memoryStore.setAuditSeq(maxSeq);

    for (const n of notifications) memoryStore.notifications.set(n.id, n);
    for (const st of systemSettings) memoryStore.systemSettings.set(st.key, st);
  }

  public static saveUser(user: any): Promise<void> {
    return this.enqueue(`User:${user.id}`, async (prisma) => {
      const data = {
        username: user.username ?? null,
        email: user.email ?? null,
        passwordHash: user.passwordHash ?? '',
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        status: user.status,
        groupSuspended: Boolean(user.groupSuspended),
        preferredLanguage: user.preferredLanguage || 'en',
        activationToken: user.activationToken ?? null,
        activationExpiresAt: user.activationExpiresAt ? new Date(user.activationExpiresAt) : null,
        passwordResetToken: user.passwordResetToken ?? null,
        passwordResetExpiresAt: user.passwordResetExpiresAt ? new Date(user.passwordResetExpiresAt) : null,
        lastLoginAt: user.lastLoginAt ? new Date(user.lastLoginAt) : null,
        createdAt: user.createdAt ? new Date(user.createdAt) : new Date(),
        updatedAt: user.updatedAt ? new Date(user.updatedAt) : new Date()
      };
      await prisma.user.upsert({
        where: { id: user.id },
        create: { id: user.id, ...data },
        update: data
      });
    });
  }

  public static saveSession(session: any): Promise<void> {
    return this.enqueue(`Session:${session.id}`, async (prisma) => {
      const data = {
        userId: session.userId,
        tokenHash: session.tokenHash,
        ipAddress: session.ipAddress ?? null,
        userAgent: session.userAgent ?? null,
        isRevoked: Boolean(session.isRevoked),
        expiresAt: new Date(session.expiresAt),
        createdAt: session.createdAt ? new Date(session.createdAt) : new Date()
      };
      await prisma.session.upsert({
        where: { id: session.id },
        create: { id: session.id, ...data },
        update: data
      });
    });
  }

  public static saveTwoFactor(tf: any): Promise<void> {
    return this.enqueue(`TwoFactorSetting:${tf.userId}`, async (prisma) => {
      const data = {
        method: tf.method || 'TOTP',
        secretEncrypted: tf.secretEncrypted,
        isEnabled: Boolean(tf.isEnabled),
        tempEmailCodeHash: tf.tempEmailCodeHash ?? null,
        tempEmailCodeExpiresAt: tf.tempEmailCodeExpiresAt ? new Date(tf.tempEmailCodeExpiresAt) : null,
        temp2faToken: tf.temp2faToken ?? null,
        temp2faExpiresAt: tf.temp2faExpiresAt ? new Date(tf.temp2faExpiresAt) : null
      };
      await prisma.twoFactorSetting.upsert({
        where: { userId: tf.userId },
        create: { id: tf.id, userId: tf.userId, ...data },
        update: data
      });
    });
  }

  public static saveGroup(group: any): Promise<void> {
    return this.enqueue(`Group:${group.id}`, async (prisma) => {
      const data = {
        code: group.code,
        name: group.name,
        description: group.description ?? null,
        isActive: Boolean(group.isActive),
        createdById: group.createdById,
        createdAt: group.createdAt ? new Date(group.createdAt) : new Date(),
        updatedAt: group.updatedAt ? new Date(group.updatedAt) : new Date()
      };
      await prisma.group.upsert({
        where: { id: group.id },
        create: { id: group.id, ...data },
        update: data
      });
    });
  }

  public static saveGroupMember(member: any): Promise<void> {
    return this.enqueue(`GroupMember:${member.groupId}:${member.userId}`, async (prisma) => {
      await prisma.groupMember.upsert({
        where: { groupId_userId: { groupId: member.groupId, userId: member.userId } },
        create: {
          id: member.id,
          groupId: member.groupId,
          userId: member.userId,
          joinedAt: member.joinedAt ? new Date(member.joinedAt) : new Date()
        },
        update: {}
      });
    });
  }

  public static deleteGroupMember(groupId: string, userId: string): Promise<void> {
    return this.enqueue(`DeleteGroupMember:${groupId}:${userId}`, async (prisma) => {
      await prisma.groupMember.deleteMany({ where: { groupId, userId } });
    });
  }

  public static saveTestDefinition(testDef: any): Promise<void> {
    return this.enqueue(`TestDefinition:${testDef.id}`, async (prisma) => {
      const data = {
        code: testDef.code,
        category: testDef.category,
        publisher: testDef.publisher ?? null,
        isActive: Boolean(testDef.isActive),
        createdById: normalizeNullableUserId(testDef.createdById),
        createdAt: testDef.createdAt ? new Date(testDef.createdAt) : new Date(),
        updatedAt: testDef.updatedAt ? new Date(testDef.updatedAt) : new Date()
      };
      await prisma.testDefinition.upsert({
        where: { id: testDef.id },
        create: { id: testDef.id, ...data },
        update: data
      });
    });
  }

  public static saveTestVersion(version: any): Promise<void> {
    return this.enqueue(`TestVersion:${version.id}`, async (prisma) => {
      const data = {
        testDefinitionId: version.testDefinitionId,
        versionString: version.versionString,
        status: version.status,
        schemaJson: toRequiredJsonValue(version.schemaJson),
        supportedLanguages: Array.isArray(version.supportedLanguages) ? version.supportedLanguages : [],
        publishedAt: version.publishedAt ? new Date(version.publishedAt) : null,
        publishedById: normalizeNullableUserId(version.publishedById),
        isImmutable: Boolean(version.isImmutable),
        createdAt: version.createdAt ? new Date(version.createdAt) : new Date()
      };
      await prisma.testVersion.upsert({
        where: { id: version.id },
        create: { id: version.id, ...data },
        update: data
      });
    });
  }

  public static saveScoringDefinition(def: any): Promise<void> {
    return this.enqueue(`ScoringDefinition:${def.id}`, async (prisma) => {
      const data = {
        testVersionId: def.testVersionId,
        scoringType: def.scoringType,
        algorithmVersion: def.algorithmVersion,
        rulesJson: toRequiredJsonValue(def.rulesJson),
        requiresApproval: Boolean(def.requiresApproval),
        createdAt: def.createdAt ? new Date(def.createdAt) : new Date()
      };
      await prisma.scoringDefinition.upsert({
        where: { id: def.id },
        create: { id: def.id, ...data },
        update: data
      });
    });
  }

  public static saveAssignment(assignment: any): Promise<void> {
    return this.enqueue(`TestAssignment:${assignment.id}`, async (prisma) => {
      const data = {
        clientId: assignment.clientId,
        testVersionId: assignment.testVersionId,
        groupId: assignment.groupId ?? null,
        assignedById: assignment.assignedById,
        priority: assignment.priority,
        dueDate: assignment.dueDate ? new Date(assignment.dueDate) : null,
        status: assignment.status,
        assignedAt: assignment.assignedAt ? new Date(assignment.assignedAt) : new Date(),
        completedAt: assignment.completedAt ? new Date(assignment.completedAt) : null
      };
      await prisma.testAssignment.upsert({
        where: { id: assignment.id },
        create: { id: assignment.id, ...data },
        update: data
      });
    });
  }

  public static saveAttempt(attempt: any): Promise<void> {
    return this.enqueue(`AssessmentAttempt:${attempt.id}`, async (prisma) => {
      const data = {
        assignmentId: attempt.assignmentId,
        clientId: attempt.clientId,
        testVersionId: attempt.testVersionId,
        assessmentStatus: attempt.assessmentStatus,
        scoringStatus: attempt.scoringStatus,
        currentSectionIndex: Number(attempt.currentSectionIndex ?? 0),
        currentPageIndex: Number(attempt.currentPageIndex ?? 0),
        startedAt: attempt.startedAt ? new Date(attempt.startedAt) : null,
        submittedAt: attempt.submittedAt ? new Date(attempt.submittedAt) : null,
        lastSavedAt: attempt.lastSavedAt ? new Date(attempt.lastSavedAt) : new Date(),
        isLocked: Boolean(attempt.isLocked),
        ipAddress: attempt.ipAddress ?? null
      };
      await prisma.assessmentAttempt.upsert({
        where: { id: attempt.id },
        create: { id: attempt.id, ...data },
        update: data
      });
    });
  }

  public static saveAnswer(answer: any): Promise<void> {
    return this.enqueue(`AssessmentAnswer:${answer.attemptId}:${answer.questionId}`, async (prisma) => {
      const data = {
        sectionId: answer.sectionId ?? '',
        answerValue: toRequiredJsonValue(answer.answerValue),
        revision: Number(answer.revision ?? 1),
        updatedAt: answer.updatedAt ? new Date(answer.updatedAt) : new Date()
      };
      await prisma.assessmentAnswer.upsert({
        where: { attemptId_questionId: { attemptId: answer.attemptId, questionId: answer.questionId } },
        create: {
          id: answer.id,
          attemptId: answer.attemptId,
          questionId: answer.questionId,
          createdAt: answer.createdAt ? new Date(answer.createdAt) : new Date(),
          ...data
        },
        update: data
      });
    });
  }

  public static saveScoringRecord(record: any): Promise<void> {
    return this.enqueue(`ScoringRecord:${record.id}`, async (prisma) => {
      const data = {
        attemptId: record.attemptId,
        scorerId: normalizeNullableUserId(record.scorerId),
        autoScoresJson: toJsonValue(record.autoScoresJson),
        manualScoresJson: toJsonValue(record.manualScoresJson),
        finalScoresJson: toJsonValue(record.finalScoresJson),
        clinicalNotes: record.clinicalNotes ?? null,
        isApproved: Boolean(record.isApproved),
        approvedById: normalizeNullableUserId(record.approvedById),
        approvedAt: record.approvedAt ? new Date(record.approvedAt) : null,
        completedAt: record.completedAt ? new Date(record.completedAt) : null
      };
      await prisma.scoringRecord.upsert({
        where: { attemptId: record.attemptId },
        create: { id: record.id, ...data },
        update: data
      });
    });
  }

  public static saveResultReport(report: any): Promise<void> {
    return this.enqueue(`ResultReport:${report.id}`, async (prisma) => {
      const data = {
        reportNumber: report.reportNumber,
        scoringRecordId: report.scoringRecordId,
        attemptId: report.attemptId,
        generatedById: normalizeNullableUserId(report.generatedById),
        filePath: report.filePath,
        fileHash: report.fileHash,
        downloadCount: Number(report.downloadCount ?? 0),
        createdAt: report.createdAt ? new Date(report.createdAt) : new Date()
      };
      await prisma.resultReport.upsert({
        where: { id: report.id },
        create: { id: report.id, ...data },
        update: data
      });
    });
  }

  public static saveAuditEvent(event: AuditEventRecord): Promise<void> {
    return this.enqueue(`AuditEvent:${event.sequenceNumber}`, async (prisma) => {
      await prisma.auditEvent.upsert({
        where: { id: event.id },
        create: {
          id: event.id,
          sequenceNumber: BigInt(event.sequenceNumber),
          userId: normalizeNullableUserId(event.userId),
          role: event.role,
          action: event.action,
          targetType: event.targetType,
          targetId: event.targetId,
          ipAddress: event.ipAddress ?? null,
          correlationId: event.correlationId,
          metadata: toJsonValue(event.metadata),
          status: event.status,
          prevHash: event.prevHash,
          currentHash: event.currentHash,
          createdAt: event.createdAt ? new Date(event.createdAt) : new Date()
        },
        update: {}
      });
    });
  }
}
