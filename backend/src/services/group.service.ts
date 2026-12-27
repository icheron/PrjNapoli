import crypto from 'crypto';
import { memoryStore } from '../db/datastore.js';
import { PostgresSync } from '../db/postgres-sync.js';
import { UserRole, UserStatus } from '../common/types.js';
import { BadRequestError, NotFoundError, ForbiddenError, ConflictError } from '../common/errors.js';
import { AuditService } from './audit.service.js';

export interface GroupRecord {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

export class GroupService {
  /**
   * Creates a new institutional group
   */
  public static async createGroup(
    actor: { id: string; role: UserRole },
    data: { code: string; name: string; description?: string }
  ): Promise<GroupRecord> {
    if (actor.role !== UserRole.SUPER_ADMIN && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenError('Only Administrators can manage groups');
    }

    const cleanCode = data.code.toUpperCase().trim();
    const existing = Array.from(memoryStore.groups.values()).find(g => g.code === cleanCode);
    if (existing) {
      throw new ConflictError(`A group with code ${cleanCode} already exists`);
    }

    const group: GroupRecord = {
      id: crypto.randomUUID(),
      code: cleanCode,
      name: data.name.trim(),
      description: data.description || null,
      isActive: true,
      createdById: actor.id,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    memoryStore.groups.set(group.id, group);
    await PostgresSync.saveGroup(group);

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'GROUP_CREATE',
      targetType: 'Group',
      targetId: group.id,
      metadata: { code: group.code, name: group.name }
    });

    return group;
  }

  /**
   * Assigns a client to a group
   */
  public static async addMember(
    actor: { id: string; role: UserRole },
    groupId: string,
    userId: string
  ): Promise<void> {
    const group = memoryStore.groups.get(groupId);
    if (!group) throw new NotFoundError('Group not found');

    const user = memoryStore.users.get(userId);
    if (!user) throw new NotFoundError('User not found');

    const memberKey = `${groupId}:${userId}`;
    if (memoryStore.groupMembers.has(memberKey)) {
      throw new ConflictError('User is already a member of this group');
    }

    const member = {
      id: crypto.randomUUID(),
      groupId,
      userId,
      joinedAt: new Date()
    };
    memoryStore.groupMembers.set(memberKey, member);
    await PostgresSync.saveGroupMember(member);

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'GROUP_MEMBER_ADD',
      targetType: 'GroupMember',
      targetId: memberKey,
      metadata: { groupId, userId, groupCode: group.code }
    });
  }

  /**
   * Removes a client from a group
   */
  public static async removeMember(
    actor: { id: string; role: UserRole },
    groupId: string,
    userId: string
  ): Promise<void> {
    const memberKey = `${groupId}:${userId}`;
    if (!memoryStore.groupMembers.has(memberKey)) {
      throw new NotFoundError('Membership not found');
    }

    memoryStore.groupMembers.delete(memberKey);
    await PostgresSync.deleteGroupMember(groupId, userId);

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'GROUP_MEMBER_REMOVE',
      targetType: 'GroupMember',
      targetId: memberKey,
      metadata: { groupId, userId }
    });
  }

  /**
   * Toggles group status with cascade account handling:
   * "When a group is deactivated, its linked accounts must become inaccessible according to the configured account policy.
   * Reactivating the group must restore access only for accounts that are individually active.
   * An individually deactivated account must not automatically become active when its group is reactivated."
   */
  public static async setGroupStatus(
    actor: { id: string; role: UserRole },
    groupId: string,
    isActive: boolean
  ): Promise<GroupRecord> {
    const group = memoryStore.groups.get(groupId);
    if (!group) throw new NotFoundError('Group not found');

    const prevActive = group.isActive;
    group.isActive = isActive;
    group.updatedAt = new Date();
    await PostgresSync.saveGroup(group);

    // Find all group members
    const members = Array.from(memoryStore.groupMembers.values()).filter(m => m.groupId === groupId);

    for (const member of members) {
      const user = memoryStore.users.get(member.userId);
      if (!user) continue;

      if (!isActive) {
        // Group deactivated: if user was active, suspend with note
        if (user.status === UserStatus.ACTIVE) {
          user.status = UserStatus.SUSPENDED;
          user.groupSuspended = true; // Flag for group cascade
          user.updatedAt = new Date();
          await PostgresSync.saveUser(user);

          // Revoke sessions
          for (const s of memoryStore.sessions.values()) {
            if (s.userId === user.id) {
              s.isRevoked = true;
              await PostgresSync.saveSession(s);
            }
          }
        }
      } else {
        // Group reactivated: restore ONLY if user was suspended purely due to group deactivation
        if (user.status === UserStatus.SUSPENDED && user.groupSuspended === true) {
          user.status = UserStatus.ACTIVE;
          user.groupSuspended = false;
          user.updatedAt = new Date();
          await PostgresSync.saveUser(user);
        }
        // If user was individually INACTIVE/SUSPENDED, do NOT activate them!
      }
    }

    await AuditService.log({
      userId: actor.id,
      role: actor.role,
      action: 'GROUP_STATUS_CHANGE',
      targetType: 'Group',
      targetId: group.id,
      metadata: { groupCode: group.code, prevActive, isActive, memberCount: members.length }
    });

    return group;
  }

  /**
   * Lists all groups
   */
  public static listGroups(): (GroupRecord & { memberCount: number })[] {
    return Array.from(memoryStore.groups.values()).map(g => {
      const count = Array.from(memoryStore.groupMembers.values()).filter(m => m.groupId === g.id).length;
      return { ...g, memberCount: count };
    });
  }

  /**
   * Retrieves group by ID with member details
   */
  public static getGroupDetails(groupId: string): any {
    const group = memoryStore.groups.get(groupId);
    if (!group) throw new NotFoundError('Group not found');

    const members = Array.from(memoryStore.groupMembers.values())
      .filter(m => m.groupId === groupId)
      .map(m => {
        const u = memoryStore.users.get(m.userId);
        return {
          id: m.id,
          userId: m.userId,
          username: u?.username,
          email: u?.email,
          firstName: u?.firstName,
          lastName: u?.lastName,
          status: u?.status,
          joinedAt: m.joinedAt
        };
      });

    return { ...group, members };
  }
}
