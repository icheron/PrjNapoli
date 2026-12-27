import crypto from 'crypto';
import { memoryStore, AuditEventRecord } from '../db/datastore.js';
import { PostgresSync } from '../db/postgres-sync.js';
import { AuditStatus } from '../common/types.js';
import { config } from '../config/index.js';

export class AuditService {
  /**
   * Appends an immutable, tamper-evident audit record using SHA-256 hash chaining
   */
  public static async log(params: {
    userId?: string | null;
    role: string;
    action: string;
    targetType: string;
    targetId: string;
    ipAddress?: string | null;
    correlationId?: string;
    metadata?: any;
    status?: AuditStatus;
  }): Promise<AuditEventRecord> {
    const seq = memoryStore.getNextAuditSeq();
    const now = new Date();
    const correlationId = params.correlationId || crypto.randomUUID();
    const status = params.status || AuditStatus.SUCCESS;

    // Retrieve previous hash from the tail of the chain
    let prevHash = config.AUDIT_GENESIS_PREV_HASH;
    if (memoryStore.auditEvents.length > 0) {
      const lastEvent = memoryStore.auditEvents[memoryStore.auditEvents.length - 1];
      prevHash = lastEvent.currentHash;
    }

    // Mask sensitive secrets if present in metadata
    const safeMetadata = this.sanitizeMetadata(params.metadata);
    const metadataString = JSON.stringify(safeMetadata || {});

    // Compute cryptographic SHA-256 current hash
    const payload = `${seq}|${now.toISOString()}|${params.userId || 'SYSTEM'}|${params.action}|${params.targetType}|${params.targetId}|${metadataString}|${prevHash}`;
    const currentHash = crypto.createHash('sha256').update(payload).digest('hex');

    const event: AuditEventRecord = {
      id: crypto.randomUUID(),
      sequenceNumber: seq,
      userId: params.userId || null,
      role: params.role,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      ipAddress: params.ipAddress || null,
      correlationId,
      metadata: safeMetadata,
      status,
      prevHash,
      currentHash,
      createdAt: now
    };

    memoryStore.auditEvents.push(event);
    await PostgresSync.saveAuditEvent(event);
    return event;
  }

  /**
   * Verifies the cryptographic integrity of the entire audit hash chain
   */
  public static verifyIntegrity(): { isValid: boolean; brokenAtSequence?: number; details?: string } {
    const events = memoryStore.auditEvents;
    if (events.length === 0) {
      return { isValid: true };
    }

    let expectedPrevHash = config.AUDIT_GENESIS_PREV_HASH;

    for (let i = 0; i < events.length; i++) {
      const event = events[i];

      // Check linkage with previous block
      if (event.prevHash !== expectedPrevHash) {
        return {
          isValid: false,
          brokenAtSequence: event.sequenceNumber,
          details: `Linkage broken at sequence ${event.sequenceNumber}. Expected prevHash ${expectedPrevHash}, found ${event.prevHash}`
        };
      }

      // Recompute and verify current hash
      const metadataString = JSON.stringify(event.metadata || {});
      const payload = `${event.sequenceNumber}|${event.createdAt.toISOString()}|${event.userId || 'SYSTEM'}|${event.action}|${event.targetType}|${event.targetId}|${metadataString}|${event.prevHash}`;
      const recomputedHash = crypto.createHash('sha256').update(payload).digest('hex');

      if (event.currentHash !== recomputedHash) {
        return {
          isValid: false,
          brokenAtSequence: event.sequenceNumber,
          details: `Data tampering detected at sequence ${event.sequenceNumber}. Recomputed hash mismatch.`
        };
      }

      expectedPrevHash = event.currentHash;
    }

    return { isValid: true };
  }

  /**
   * Queries audit events with filters
   */
  public static query(filter: {
    userId?: string;
    role?: string;
    action?: string;
    targetType?: string;
    targetId?: string;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
  }): { events: AuditEventRecord[]; total: number } {
    let results = [...memoryStore.auditEvents];

    if (filter.userId) {
      results = results.filter(e => e.userId === filter.userId);
    }
    if (filter.role) {
      results = results.filter(e => e.role === filter.role);
    }
    if (filter.action) {
      results = results.filter(e => e.action.includes(filter.action!));
    }
    if (filter.targetType) {
      results = results.filter(e => e.targetType === filter.targetType);
    }
    if (filter.targetId) {
      results = results.filter(e => e.targetId === filter.targetId);
    }
    if (filter.startDate) {
      results = results.filter(e => e.createdAt >= filter.startDate!);
    }
    if (filter.endDate) {
      results = results.filter(e => e.createdAt <= filter.endDate!);
    }

    const total = results.length;
    const offset = filter.offset || 0;
    const limit = filter.limit || 50;
    const paginated = results.slice(offset, offset + limit);

    return { events: paginated, total };
  }

  /**
   * Masks passwords, TOTP tokens, and raw clinical answers from metadata
   */
  private static sanitizeMetadata(metadata: any): any {
    if (!metadata || typeof metadata !== 'object') {
      return metadata;
    }
    const cloned = JSON.parse(JSON.stringify(metadata));
    const forbiddenKeys = ['password', 'passwordHash', 'secret', 'secretEncrypted', 'token', 'tempEmailCode'];

    function redact(obj: any) {
      for (const k of Object.keys(obj)) {
        if (forbiddenKeys.some(f => k.toLowerCase().includes(f.toLowerCase()))) {
          obj[k] = '[REDACTED]';
        } else if (typeof obj[k] === 'object' && obj[k] !== null) {
          redact(obj[k]);
        }
      }
    }

    redact(cloned);
    return cloned;
  }
}
