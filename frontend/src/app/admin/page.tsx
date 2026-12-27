'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { LanguageProvider, useLanguage } from '../../lib/language-context';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { apiRequest } from '../../lib/api';
import {
  LayoutDashboard,
  FileCode2,
  Users,
  FolderKanban,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  LogOut,
  Upload,
  RefreshCw,
  UserPlus,
  UserMinus,
  ChevronDown,
  ChevronRight,
  Info
} from 'lucide-react';

function AdminPortalContent() {
  const router = useRouter();
  const { t } = useLanguage();

  const [activeTab, setActiveTab] = useState<
    'DASHBOARD' | 'TESTS' | 'ASSIGNMENTS' | 'CLIENTS' | 'GROUPS' | 'AUDIT'
  >('DASHBOARD');
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Dashboard
  const [stats, setStats] = useState<any>(null);

  // Test Library
  const [tests, setTests] = useState<any[]>([]);
  const [importJson, setImportJson] = useState('');
  const [validationResult, setValidationResult] = useState<any>(null);

  // Assignments
  const [assignments, setAssignments] = useState<any[]>([]);
  const [assignClientId, setAssignClientId] = useState('');
  const [assignTestVersionId, setAssignTestVersionId] = useState('');
  const [assignGroupId, setAssignGroupId] = useState('');
  const [assignGroupPreview, setAssignGroupPreview] = useState<any>(null);

  // Clients
  const [clients, setClients] = useState<any[]>([]);
  const [newClientUsername, setNewClientUsername] = useState('');
  const [newClientPassword, setNewClientPassword] = useState('');
  const [newClientFirstName, setNewClientFirstName] = useState('');
  const [newClientLastName, setNewClientLastName] = useState('');

  // Groups
  const [groups, setGroups] = useState<any[]>([]);
  const [newGroupCode, setNewGroupCode] = useState('');
  const [newGroupName, setNewGroupName] = useState('');

  // Group membership management
  const [selectedGroupForMembers, setSelectedGroupForMembers] = useState('');
  const [selectedGroupDetails, setSelectedGroupDetails] = useState<any>(null);
  const [addMemberClientId, setAddMemberClientId] = useState('');
  const [memberLoading, setMemberLoading] = useState(false);

  // Audit
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [hashVerification, setHashVerification] = useState<any>(null);

  // Notices
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setErrorNotice(null);
    setTimeout(() => setStatusNotice(null), 6000);
  };
  const notifyError = (msg: string) => {
    setErrorNotice(msg);
    setStatusNotice(null);
  };

  const loadData = useCallback(async () => {
    try {
      const me = await apiRequest('/auth/me');
      if (me.data.user.role !== 'SUPER_ADMIN' && me.data.user.role !== 'ADMIN') {
        router.push('/login?portal=admin');
        return;
      }
      setUser(me.data.user);

      const [overview, testsRes, assignRes, clientsRes, groupsRes] = await Promise.all([
        apiRequest('/analytics/overview'),
        apiRequest('/tests'),
        apiRequest('/assignments'),
        apiRequest('/admin/users?role=CLIENT'),
        apiRequest('/admin/groups')
      ]);

      setStats(overview.data);
      setTests(testsRes.data.tests || []);
      setAssignments(assignRes.data.assignments || []);
      setClients(clientsRes.data.users || []);
      setGroups(groupsRes.data.groups || []);

      if (me.data.user.role === 'SUPER_ADMIN') {
        const auditRes = await apiRequest('/audit/events');
        setAuditLogs(auditRes.data.events || []);
      }
    } catch {
      router.push('/login?portal=admin');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Load group details when group is selected in membership panel
  useEffect(() => {
    if (!selectedGroupForMembers) {
      setSelectedGroupDetails(null);
      return;
    }
    setMemberLoading(true);
    apiRequest(`/admin/groups/${selectedGroupForMembers}`)
      .then(res => setSelectedGroupDetails(res.data.group))
      .catch(() => setSelectedGroupDetails(null))
      .finally(() => setMemberLoading(false));
  }, [selectedGroupForMembers]);

  // Load group preview for assignment
  useEffect(() => {
    if (!assignGroupId) {
      setAssignGroupPreview(null);
      return;
    }
    apiRequest(`/admin/groups/${assignGroupId}`)
      .then(res => setAssignGroupPreview(res.data.group))
      .catch(() => setAssignGroupPreview(null));
  }, [assignGroupId]);

  const handleLogout = async () => {
    try { await apiRequest('/auth/logout', { method: 'POST' }); } finally {
      router.push('/login?portal=admin');
    }
  };

  // ── Test Engine ──────────────────────────────────────────────────
  const handleValidateTestJson = async () => {
    setErrorNotice(null); setStatusNotice(null);
    try {
      const parsed = JSON.parse(importJson);
      const res = await apiRequest('/tests/validate', { method: 'POST', body: JSON.stringify(parsed) });
      setValidationResult(res);
      if (res.success) notify('Schema validation succeeded — ready to import.');
      else notifyError(`Validation errors: ${(res.errors || []).join('; ')}`);
    } catch (e: any) { notifyError(`Invalid JSON: ${e.message}`); }
  };

  const handleImportAndPublish = async () => {
    setErrorNotice(null); setStatusNotice(null);
    try {
      const parsed = JSON.parse(importJson);
      const importRes = await apiRequest('/tests/import', { method: 'POST', body: JSON.stringify(parsed) });
      await apiRequest(`/tests/${importRes.data.versionId}/publish`, { method: 'POST' });
      notify(`Test '${parsed.test.code}' v${importRes.data.version} imported and published (Immutable).`);
      setImportJson(''); setValidationResult(null);
      loadData();
    } catch (e: any) { notifyError(e.message || 'Import failed'); }
  };

  // ── Client management ───────────────────────────────────────────
  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorNotice(null);
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newClientUsername,
          password: newClientPassword,
          role: 'CLIENT',
          firstName: newClientFirstName,
          lastName: newClientLastName
        })
      });
      notify(`Client account '${newClientUsername}' created.`);
      setNewClientUsername(''); setNewClientPassword('');
      setNewClientFirstName(''); setNewClientLastName('');
      loadData();
    } catch (err: any) { notifyError(err.message || 'Failed to create client'); }
  };

  // ── Group management ────────────────────────────────────────────
  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorNotice(null);
    try {
      await apiRequest('/admin/groups', {
        method: 'POST',
        body: JSON.stringify({ code: newGroupCode, name: newGroupName })
      });
      notify(`Group '${newGroupName}' created.`);
      setNewGroupCode(''); setNewGroupName('');
      loadData();
    } catch (err: any) { notifyError(err.message || 'Failed to create group'); }
  };

  const handleAddMemberToGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupForMembers || !addMemberClientId) return;
    setMemberLoading(true);
    try {
      await apiRequest(`/admin/groups/${selectedGroupForMembers}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId: addMemberClientId })
      });
      const res = await apiRequest(`/admin/groups/${selectedGroupForMembers}`);
      setSelectedGroupDetails(res.data.group);
      setAddMemberClientId('');
      notify('Client added to group successfully.');
      loadData();
    } catch (err: any) { notifyError(err.message || 'Failed to add member'); }
    finally { setMemberLoading(false); }
  };

  const handleRemoveMemberFromGroup = async (groupId: string, userId: string, username: string) => {
    if (!confirm(`Remove "${username}" from this group?`)) return;
    setMemberLoading(true);
    try {
      await apiRequest(`/admin/groups/${groupId}/members/${userId}`, { method: 'DELETE' });
      const res = await apiRequest(`/admin/groups/${groupId}`);
      setSelectedGroupDetails(res.data.group);
      notify(`Client '${username}' removed from group.`);
      loadData();
    } catch (err: any) { notifyError(err.message || 'Failed to remove member'); }
    finally { setMemberLoading(false); }
  };

  // ── Assignments ─────────────────────────────────────────────────
  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault(); setErrorNotice(null);
    try {
      if (assignGroupId) {
        const res = await apiRequest('/assignments/group', {
          method: 'POST',
          body: JSON.stringify({ groupId: assignGroupId, testVersionId: assignTestVersionId, priority: 'HIGH' })
        });
        notify(`Group assignment complete: ${res.data.createdCount} new assignment(s), ${res.data.skippedCount} duplicate(s) skipped.`);
      } else {
        await apiRequest('/assignments', {
          method: 'POST',
          body: JSON.stringify({ clientId: assignClientId, testVersionId: assignTestVersionId, priority: 'NORMAL' })
        });
        notify('Assessment assigned to client successfully.');
      }
      setAssignClientId(''); setAssignGroupId(''); setAssignGroupPreview(null);
      loadData();
    } catch (err: any) { notifyError(err.message || 'Failed to create assignment'); }
  };

  // ── Audit ───────────────────────────────────────────────────────
  const handleVerifyAuditChain = async () => {
    try {
      const res = await apiRequest('/audit/verify');
      setHashVerification(res.data);
    } catch (err: any) { notifyError(err.message || 'Audit verification failed'); }
  };

  // ── Helpers ─────────────────────────────────────────────────────
  const getClientGroupName = (clientId: string): string => {
    const group = groups.find(g => g.members?.some((m: any) => (m.id || m) === clientId));
    return group ? group.name : '—';
  };

  // clients not yet in the selected group
  const availableClientsForGroup = selectedGroupForMembers
    ? clients.filter(c => {
        const details = selectedGroupDetails;
        if (!details?.members) return true;
        return !details.members.some((m: any) => (m.id || m) === c.id);
      })
    : clients;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-slate-900 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-xs text-slate-500 font-medium">{t.common.loading}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-napoli-500 flex items-center justify-center text-white font-bold text-base shadow-xs">N</div>
            <div>
              <span className="font-bold text-base tracking-tight">NAPOLI</span>
              <span className="text-xs text-slate-400 ml-2 hidden sm:inline">Administration Control Center</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 hidden md:inline">
              Logged in as <strong className="text-white">{user?.email || user?.username}</strong> ({user?.role})
            </span>
            <LanguageSwitcher />
            <button onClick={handleLogout} className="text-xs text-slate-400 hover:text-white p-2 rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full flex-1 flex flex-col md:flex-row gap-8">
        {/* Sidebar */}
        <aside className="w-full md:w-56 shrink-0">
          <nav className="bg-white rounded-2xl p-2 border border-slate-200/80 shadow-xs space-y-1">
            {([
              { key: 'DASHBOARD', icon: <LayoutDashboard className="w-4 h-4" />, label: t.admin.navDashboard },
              { key: 'TESTS',     icon: <FileCode2 className="w-4 h-4" />,       label: t.admin.navTestLibrary },
              { key: 'ASSIGNMENTS', icon: <ClipboardList className="w-4 h-4" />, label: t.admin.navAssignments },
              { key: 'CLIENTS',   icon: <Users className="w-4 h-4" />,           label: t.admin.navClients },
              { key: 'GROUPS',    icon: <FolderKanban className="w-4 h-4" />,    label: t.admin.navGroups },
            ] as const).map(nav => (
              <button
                key={nav.key}
                onClick={() => setActiveTab(nav.key)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === nav.key ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {nav.icon} {nav.label}
              </button>
            ))}
            {user?.role === 'SUPER_ADMIN' && (
              <button
                onClick={() => setActiveTab('AUDIT')}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === 'AUDIT' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <ShieldCheck className="w-4 h-4" /> {t.admin.navAudit}
              </button>
            )}
          </nav>
        </aside>

        {/* Content */}
        <main className="flex-1 min-w-0">
          {statusNotice && (
            <div className="mb-5 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2.5 shadow-2xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /><span>{statusNotice}</span>
            </div>
          )}
          {errorNotice && (
            <div className="mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2.5 shadow-2xs">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" /><span>{errorNotice}</span>
            </div>
          )}

          {/* ── DASHBOARD ─────────────────────────────────── */}
          {activeTab === 'DASHBOARD' && stats && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Total Clients',     value: stats.totalRegisteredClients, color: 'text-slate-900' },
                  { label: 'Published Tests',   value: stats.totalPublishedTests,    color: 'text-slate-900' },
                  { label: 'Active Assignments',value: stats.totalAssignments,       color: 'text-slate-900' },
                  { label: 'Completion Rate',   value: `${stats.completionRate}%`,   color: 'text-emerald-600' },
                ].map(stat => (
                  <div key={stat.label} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                    <span className="text-xs font-semibold text-slate-500 block mb-1">{stat.label}</span>
                    <span className={`text-2xl font-bold ${stat.color}`}>{stat.value}</span>
                  </div>
                ))}
              </div>
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs">
                <h3 className="text-sm font-bold text-slate-900 mb-4">Assessment Progress per Instrument</h3>
                <div className="space-y-3">
                  {(stats.testBreakdown || []).map((tItem: any) => (
                    <div key={tItem.testId} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                      <div><strong className="text-slate-900">{tItem.name}</strong> ({tItem.code} v{tItem.version})</div>
                      <div className="flex items-center gap-4 text-slate-600">
                        <span>Total: {tItem.total}</span>
                        <span className="font-semibold text-emerald-600">Completed: {tItem.completed}</span>
                      </div>
                    </div>
                  ))}
                  {!(stats.testBreakdown?.length) && (
                    <p className="text-xs text-slate-400 italic">No assessments assigned yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── TEST LIBRARY ──────────────────────────────── */}
          {activeTab === 'TESTS' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs">
                <h3 className="text-base font-bold text-slate-900 mb-1">Dynamic Test Engine Library</h3>
                <p className="text-xs text-slate-500 mb-4">Import psychological tests in JSON format without code recompilation or redeployment.</p>
                {user?.role === 'SUPER_ADMIN' && (
                  <div className="mt-2 pt-4 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-700 mb-2">Import Declarative Test JSON (Schema v1.0)</label>
                    <textarea
                      rows={6}
                      value={importJson}
                      onChange={e => setImportJson(e.target.value)}
                      placeholder='{ "schema_version": "1.0", "test": { "code": "EXAMPLE-01", ... } }'
                      className="w-full p-3 font-mono text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                    <div className="flex gap-2 mt-3">
                      <button type="button" onClick={handleValidateTestJson}
                        className="py-2 px-4 rounded-xl border border-slate-300 text-xs font-semibold hover:bg-slate-50">
                        Validate JSON Schema
                      </button>
                      <button type="button" disabled={!importJson.trim()} onClick={handleImportAndPublish}
                        className="py-2 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" /> Import &amp; Publish (Immutable)
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Version</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Immutability</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tests.map(tItem => (
                      <tr key={tItem.versionId} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-mono font-bold text-slate-900">{tItem.testCode}</td>
                        <td className="px-4 py-3 text-slate-700">{tItem.testName?.en || 'Untitled'}</td>
                        <td className="px-4 py-3 text-slate-500">{tItem.category}</td>
                        <td className="px-4 py-3 font-mono">v{tItem.version}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">{tItem.status}</span>
                        </td>
                        <td className="px-4 py-3">
                          {tItem.isImmutable
                            ? <span className="text-emerald-600 font-semibold flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Locked</span>
                            : <span className="text-amber-600 font-semibold">Draft</span>}
                        </td>
                      </tr>
                    ))}
                    {!tests.length && (
                      <tr><td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-400 italic">No tests imported yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── ASSIGNMENTS ──────────────────────────────── */}
          {activeTab === 'ASSIGNMENTS' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs">
                <h3 className="text-base font-bold text-slate-900 mb-1">Create Test Assignment</h3>
                <p className="text-xs text-slate-500 mb-4">Assign a published assessment to an individual client <em>or</em> an entire institutional group. Group assignments are distributed to all active members.</p>
                <form onSubmit={handleCreateAssignment} className="space-y-4">
                  <div className="grid sm:grid-cols-3 gap-4">
                    {/* Test selector */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Test Instrument</label>
                      <select required value={assignTestVersionId} onChange={e => setAssignTestVersionId(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900">
                        <option value="">Select Published Test...</option>
                        {tests.map(t => (
                          <option key={t.versionId} value={t.versionId}>{t.testCode} (v{t.version}) — {t.testName?.en}</option>
                        ))}
                      </select>
                    </div>

                    {/* Individual client */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Assign to Individual Client</label>
                      <select value={assignClientId}
                        onChange={e => { setAssignClientId(e.target.value); if (e.target.value) setAssignGroupId(''); }}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900">
                        <option value="">— or select client —</option>
                        {clients.map(c => (
                          <option key={c.id} value={c.id}>{c.firstName} {c.lastName} ({c.username})</option>
                        ))}
                      </select>
                    </div>

                    {/* Group */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Or Assign to Institutional Group</label>
                      <select value={assignGroupId}
                        onChange={e => { setAssignGroupId(e.target.value); if (e.target.value) setAssignClientId(''); }}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900">
                        <option value="">— or select group —</option>
                        {groups.map(g => (
                          <option key={g.id} value={g.id}>{g.name} ({g.code})</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Group preview banner */}
                  {assignGroupId && assignGroupPreview && (
                    <div className="flex items-start gap-2 p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-800">
                      <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                      <div>
                        <strong>{assignGroupPreview.name}</strong> has{' '}
                        <strong>{assignGroupPreview.memberCount ?? (assignGroupPreview.members?.length ?? 0)} active member(s)</strong>.
                        Dispatching will create one assignment per active member. Duplicate active assignments are automatically skipped.
                      </div>
                    </div>
                  )}

                  <button type="submit"
                    disabled={!assignTestVersionId || (!assignClientId && !assignGroupId)}
                    className="py-2.5 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold">
                    Dispatch Assignment
                  </button>
                </form>
              </div>

              {/* Assignment table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Client</th>
                      <th className="px-4 py-3">Test</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Client Status</th>
                      <th className="px-4 py-3">Scoring Status</th>
                      <th className="px-4 py-3">Assigned</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {assignments.map(a => (
                      <tr key={a.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-semibold text-slate-900">{a.clientName}</td>
                        <td className="px-4 py-3 text-slate-700">{a.testCode} (v{a.testVersion})</td>
                        <td className="px-4 py-3"><span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800">{a.priority}</span></td>
                        <td className="px-4 py-3">{a.assessmentStatus}</td>
                        <td className="px-4 py-3 text-slate-500">{a.scoringStatus}</td>
                        <td className="px-4 py-3 text-slate-400">{new Date(a.assignedAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                    {!assignments.length && (
                      <tr><td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-400 italic">No assignments yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── CLIENTS ──────────────────────────────────── */}
          {activeTab === 'CLIENTS' && (
            <div className="space-y-6">
              {/* Create client form */}
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs">
                <h3 className="text-base font-bold text-slate-900 mb-4">Create Client Account</h3>
                <form onSubmit={handleCreateClient} className="grid sm:grid-cols-4 gap-3">
                  <input type="text" required placeholder="Username"
                    value={newClientUsername} onChange={e => setNewClientUsername(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900" />
                  <input type="text" required placeholder="First Name"
                    value={newClientFirstName} onChange={e => setNewClientFirstName(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900" />
                  <input type="text" required placeholder="Last Name"
                    value={newClientLastName} onChange={e => setNewClientLastName(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900" />
                  <input type="password" required placeholder="Password (min 10 chars)"
                    value={newClientPassword} onChange={e => setNewClientPassword(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900" />
                  <div className="sm:col-span-4">
                    <button type="submit" className="py-2 px-4 bg-slate-900 text-white rounded-xl text-xs font-semibold">
                      Save Client
                    </button>
                  </div>
                </form>
              </div>

              {/* Client table with group column */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-700">Registered Clients</h4>
                  <span className="text-[11px] text-slate-400">
                    To add a client to a group, go to the <strong>Groups</strong> tab → Manage Members.
                  </span>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Username</th>
                      <th className="px-4 py-3">Full Name</th>
                      <th className="px-4 py-3">Group</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Language</th>
                      <th className="px-4 py-3">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {clients.map(c => (
                      <tr key={c.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-semibold text-slate-900">{c.username}</td>
                        <td className="px-4 py-3 text-slate-700">{c.firstName} {c.lastName}</td>
                        <td className="px-4 py-3 text-slate-500 italic">{getClientGroupName(c.id)}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">{c.status}</span>
                        </td>
                        <td className="px-4 py-3 font-mono">{c.preferredLanguage}</td>
                        <td className="px-4 py-3 text-slate-400">{new Date(c.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                    {!clients.length && (
                      <tr><td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-400 italic">No clients yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── GROUPS ───────────────────────────────────── */}
          {activeTab === 'GROUPS' && (
            <div className="space-y-6">
              {/* Create group */}
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs">
                <h3 className="text-base font-bold text-slate-900 mb-4">Create Institutional Group</h3>
                <form onSubmit={handleCreateGroup} className="grid sm:grid-cols-3 gap-3">
                  <input type="text" required placeholder="Group Code (e.g. GRP-CORP-01)"
                    value={newGroupCode} onChange={e => setNewGroupCode(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900" />
                  <input type="text" required placeholder="Group Name"
                    value={newGroupName} onChange={e => setNewGroupName(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900" />
                  <button type="submit" className="py-2 px-4 bg-slate-900 text-white rounded-xl text-xs font-semibold">
                    Save Group
                  </button>
                </form>
              </div>

              {/* Groups overview table */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Active Members</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {groups.map(g => (
                      <tr key={g.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-3 font-mono font-bold text-slate-900">{g.code}</td>
                        <td className="px-4 py-3 text-slate-700">{g.name}</td>
                        <td className="px-4 py-3 text-slate-500">{g.memberCount ?? 0} member(s)</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${g.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                            {g.isActive ? 'Active' : 'Deactivated'}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {!groups.length && (
                      <tr><td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-400 italic">No groups created yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* ── MANAGE MEMBERS PANEL ── */}
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs">
                <div className="flex items-center gap-2 mb-4">
                  <UserPlus className="w-4 h-4 text-slate-700" />
                  <h3 className="text-base font-bold text-slate-900">Manage Group Members</h3>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Select a group to view its current members, add new clients, or remove existing members.
                  When you later assign an assessment to this group, <strong>all active members receive it automatically</strong>.
                </p>

                {/* Group selector */}
                <div className="mb-5">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Group to Manage</label>
                  <select
                    value={selectedGroupForMembers}
                    onChange={e => { setSelectedGroupForMembers(e.target.value); setAddMemberClientId(''); }}
                    className="w-full sm:w-72 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                  >
                    <option value="">— Select a group —</option>
                    {groups.map(g => (
                      <option key={g.id} value={g.id}>{g.name} ({g.code})</option>
                    ))}
                  </select>
                </div>

                {selectedGroupForMembers && (
                  <div className="space-y-5">
                    {/* Add member form */}
                    <form onSubmit={handleAddMemberToGroup} className="flex flex-wrap items-end gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Add Client to Group</label>
                        <select
                          required
                          value={addMemberClientId}
                          onChange={e => setAddMemberClientId(e.target.value)}
                          className="w-64 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900"
                        >
                          <option value="">Select client...</option>
                          {availableClientsForGroup.map(c => (
                            <option key={c.id} value={c.id}>{c.firstName} {c.lastName} ({c.username})</option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="submit"
                        disabled={!addMemberClientId || memberLoading}
                        className="py-2 px-4 bg-slate-900 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {memberLoading ? 'Saving…' : 'Add to Group'}
                      </button>
                    </form>

                    {/* Members list */}
                    {memberLoading && !selectedGroupDetails ? (
                      <div className="text-xs text-slate-400 italic">Loading members…</div>
                    ) : selectedGroupDetails ? (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-slate-700">
                            Current Members — {selectedGroupDetails.name}
                            <span className="ml-2 text-slate-400 font-normal">
                              ({selectedGroupDetails.members?.length ?? 0} member(s))
                            </span>
                          </span>
                        </div>
                        {selectedGroupDetails.members?.length > 0 ? (
                          <div className="rounded-xl border border-slate-200 overflow-hidden">
                            <table className="w-full text-left text-xs">
                              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase tracking-wider text-[10px]">
                                <tr>
                                  <th className="px-4 py-2.5">Username</th>
                                  <th className="px-4 py-2.5">Full Name</th>
                                  <th className="px-4 py-2.5">Status</th>
                                  <th className="px-4 py-2.5">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {selectedGroupDetails.members.map((m: any) => (
                                  <tr key={m.id} className="hover:bg-slate-50/50">
                                    <td className="px-4 py-2.5 font-semibold text-slate-900">{m.username}</td>
                                    <td className="px-4 py-2.5 text-slate-700">{m.firstName} {m.lastName}</td>
                                    <td className="px-4 py-2.5">
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${m.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                                        {m.status}
                                      </span>
                                    </td>
                                    <td className="px-4 py-2.5">
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveMemberFromGroup(selectedGroupForMembers, m.id, m.username)}
                                        className="text-red-500 hover:text-red-700 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                                      >
                                        <UserMinus className="w-3.5 h-3.5" /> Remove
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-400 italic">
                            No members in this group yet. Use the form above to add clients.
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── AUDIT LOGS ───────────────────────────────── */}
          {activeTab === 'AUDIT' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">Cryptographic Audit Ledger</h3>
                  <p className="text-xs text-slate-500">Append-only SHA-256 hash-chained trail supporting ISO 9001 and ISO/IEC 27001.</p>
                </div>
                <button type="button" onClick={handleVerifyAuditChain}
                  className="py-2.5 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs">
                  <RefreshCw className="w-3.5 h-3.5" /> Verify Chain Integrity
                </button>
              </div>

              {hashVerification && (
                <div className={`p-4 rounded-xl border text-xs flex items-center gap-2.5 ${
                  hashVerification.isValid ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-red-50 border-red-200 text-red-900'
                }`}>
                  {hashVerification.isValid
                    ? <><CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /><div><strong>Chain Verified: 100% Unbroken.</strong> All cryptographic links are intact.</div></>
                    : <><AlertCircle className="w-5 h-5 text-red-600 shrink-0" /><div><strong>Integrity Breach Detected</strong> at seq #{hashVerification.brokenAtSequence}. {hashVerification.details}</div></>
                  }
                </div>
              )}

              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Seq #</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Target</th>
                      <th className="px-4 py-3">Hash (truncated)</th>
                      <th className="px-4 py-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {auditLogs.slice(-20).reverse().map((log: any) => (
                      <tr key={log.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-2 text-slate-400">#{log.sequenceNumber}</td>
                        <td className="px-4 py-2 font-sans font-bold text-slate-900">{log.action}</td>
                        <td className="px-4 py-2 text-slate-600 font-sans">{log.role}</td>
                        <td className="px-4 py-2 text-slate-500 font-sans">{log.targetType}</td>
                        <td className="px-4 py-2 text-slate-400 truncate max-w-[120px]">{log.currentHash?.slice(0, 16)}…</td>
                        <td className="px-4 py-2 text-slate-400 font-sans">{new Date(log.createdAt).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                    {!auditLogs.length && (
                      <tr><td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-400 italic">No audit events yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function AdminPortalPage() {
  return (
    <LanguageProvider>
      <AdminPortalContent />
    </LanguageProvider>
  );
}
