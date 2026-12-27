import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import { AuditStatus } from '../common/types.js';

export interface AuditEventRecord {
  id: string;
  sequenceNumber: number;
  userId: string | null;
  role: string;
  action: string;
  targetType: string;
  targetId: string;
  ipAddress: string | null;
  correlationId: string;
  metadata: any;
  status: AuditStatus;
  prevHash: string;
  currentHash: string;
  createdAt: Date;
}

export class MemoryDataStore {
  public users: Map<string, any> = new Map();
  public sessions: Map<string, any> = new Map();
  public twoFactorSettings: Map<string, any> = new Map();
  public groups: Map<string, any> = new Map();
  public groupMembers: Map<string, any> = new Map();
  public testDefinitions: Map<string, any> = new Map();
  public testVersions: Map<string, any> = new Map();
  public scoringDefinitions: Map<string, any> = new Map();
  public testAssignments: Map<string, any> = new Map();
  public assessmentAttempts: Map<string, any> = new Map();
  public assessmentAnswers: Map<string, any> = new Map();
  public assessmentStatusHistory: any[] = [];
  public scoringRecords: Map<string, any> = new Map();
  public resultAccessPolicies: Map<string, any> = new Map();
  public resultReports: Map<string, any> = new Map();
  public auditEvents: AuditEventRecord[] = [];
  public notifications: Map<string, any> = new Map();
  public systemSettings: Map<string, any> = new Map();

  private auditSeq = 0;
  private dbFilePath = path.resolve(process.cwd(), '.local_db.json');

  constructor() {
    this.loadFromFile();
  }

  public getNextAuditSeq(): number {
    this.auditSeq += 1;
    this.saveToFile();
    return this.auditSeq;
  }

  public setAuditSeq(seq: number): void {
    this.auditSeq = seq;
  }

  public saveToFile(): void {
    if (process.env.NODE_ENV === 'test' || postgresActive) return;
    try {
      const data = {
        users: Array.from(this.users.entries()),
        sessions: Array.from(this.sessions.entries()),
        twoFactorSettings: Array.from(this.twoFactorSettings.entries()),
        groups: Array.from(this.groups.entries()),
        groupMembers: Array.from(this.groupMembers.entries()),
        testDefinitions: Array.from(this.testDefinitions.entries()),
        testVersions: Array.from(this.testVersions.entries()),
        scoringDefinitions: Array.from(this.scoringDefinitions.entries()),
        testAssignments: Array.from(this.testAssignments.entries()),
        assessmentAttempts: Array.from(this.assessmentAttempts.entries()),
        assessmentAnswers: Array.from(this.assessmentAnswers.entries()),
        assessmentStatusHistory: this.assessmentStatusHistory,
        scoringRecords: Array.from(this.scoringRecords.entries()),
        resultAccessPolicies: Array.from(this.resultAccessPolicies.entries()),
        resultReports: Array.from(this.resultReports.entries()),
        auditEvents: this.auditEvents,
        auditSeq: this.auditSeq
      };
      fs.writeFileSync(this.dbFilePath, JSON.stringify(data, null, 2), 'utf8');
    } catch (err: any) {
      console.warn('[DataStore] Warning saving local db:', err.message);
    }
  }

  public loadFromFile(): void {
    if (process.env.NODE_ENV === 'test' || postgresActive) return;
    try {
      if (fs.existsSync(this.dbFilePath)) {
        const raw = fs.readFileSync(this.dbFilePath, 'utf8');
        const data = JSON.parse(raw);

        if (data.users) this.users = new Map(data.users);
        if (data.sessions) this.sessions = new Map(data.sessions);
        if (data.twoFactorSettings) this.twoFactorSettings = new Map(data.twoFactorSettings);
        if (data.groups) this.groups = new Map(data.groups);
        if (data.groupMembers) this.groupMembers = new Map(data.groupMembers);
        if (data.testDefinitions) this.testDefinitions = new Map(data.testDefinitions);
        if (data.testVersions) this.testVersions = new Map(data.testVersions);
        if (data.scoringDefinitions) this.scoringDefinitions = new Map(data.scoringDefinitions);
        if (data.testAssignments) this.testAssignments = new Map(data.testAssignments);
        if (data.assessmentAttempts) this.assessmentAttempts = new Map(data.assessmentAttempts);
        if (data.assessmentAnswers) this.assessmentAnswers = new Map(data.assessmentAnswers);
        if (data.assessmentStatusHistory) this.assessmentStatusHistory = data.assessmentStatusHistory;
        if (data.scoringRecords) this.scoringRecords = new Map(data.scoringRecords);
        if (data.resultAccessPolicies) this.resultAccessPolicies = new Map(data.resultAccessPolicies);
        if (data.resultReports) this.resultReports = new Map(data.resultReports);
        if (data.auditEvents) {
          this.auditEvents = data.auditEvents.map((e: any) => ({
            ...e,
            createdAt: new Date(e.createdAt)
          }));
        }
        if (data.auditSeq) this.auditSeq = data.auditSeq;
      }
    } catch (err: any) {
      console.warn('[DataStore] Warning loading local db:', err.message);
    }
  }

  public clear(): void {
    this.users.clear();
    this.sessions.clear();
    this.twoFactorSettings.clear();
    this.groups.clear();
    this.groupMembers.clear();
    this.testDefinitions.clear();
    this.testVersions.clear();
    this.scoringDefinitions.clear();
    this.testAssignments.clear();
    this.assessmentAttempts.clear();
    this.assessmentAnswers.clear();
    this.assessmentStatusHistory = [];
    this.scoringRecords.clear();
    this.resultAccessPolicies.clear();
    this.resultReports.clear();
    this.auditEvents = [];
    this.notifications.clear();
    this.systemSettings.clear();
    this.auditSeq = 0;
  }
}

export const memoryStore = new MemoryDataStore();

let postgresActive = false;

export function setPostgresActive(active: boolean): void {
  postgresActive = active;
}

export function isPostgresActive(): boolean {
  return postgresActive;
}

let prismaInstance: PrismaClient | null = null;

export function getPrismaClient(): PrismaClient {
  if (!prismaInstance) {
    prismaInstance = new PrismaClient();
  }
  return prismaInstance;
}
