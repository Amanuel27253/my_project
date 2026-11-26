import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import api from '../api/client';
import {
  ShieldCheck,
  UserPlus,
  PlusCircle,
  MapPin,
  Package,
  Layers,
  CheckCircle,
  AlertTriangle,
  X,
  Lock,
  Unlock,
  Key,
  Database,
  RefreshCw
} from 'lucide-react';
import { PasswordRequirements } from '../components/PasswordRequirements';
import { validatePassword } from '../utils/passwordValidator';

export const AdminPage = () => {
  const { user } = useAuth();
  const { t } = useTranslation();

  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState(urlTab || 'users');

  useEffect(() => {
    if (urlTab && ['users', 'offices', 'goods', 'quotas', 'security'].includes(urlTab)) {
      setActiveTab(urlTab);
      if (urlTab === 'security') {
        fetchSecurityData();
      }
    }
  }, [urlTab]);

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    setSearchParams({ tab: newTab });
    if (newTab === 'security') {
      fetchSecurityData();
    }
  };
  const [users, setUsers] = useState([]);
  const [locations, setLocations] = useState([]);
  const [goods, setGoods] = useState([]);
  const [quotaRules, setQuotaRules] = useState([]);
  const [loading, setLoading] = useState(true);

  // Security & System Backups State
  const [securityData, setSecurityData] = useState(null);
  const [backupNotes, setBackupNotes] = useState('');
  const [isBackingUp, setIsBackingUp] = useState(false);

  // Alert Threshold Settings (BR-14)
  const [thresholdForm, setThresholdForm] = useState({
    expiryWarningDays: 30,
    transferOverdueDays: 3
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Modals
  const [showUserModal, setShowUserModal] = useState(false);
  const [showOfficeModal, setShowOfficeModal] = useState(false);
  const [showGoodModal, setShowGoodModal] = useState(false);
  const [showQuotaModal, setShowQuotaModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [selectedUserForReset, setSelectedUserForReset] = useState(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  // Forms
  const [userForm, setUserForm] = useState({
    fullName: '',
    username: '',
    email: '',
    password: '',
    role: 'WOREDA_OFFICER',
    locationId: '',
    language: 'am',
    mustChangePassword: true
  });

  const [officeForm, setOfficeForm] = useState({
    name: '',
    nameAm: '',
    code: '',
    type: 'kebele',
    parentId: ''
  });

  const [goodForm, setGoodForm] = useState({
    name: '',
    nameAm: '',
    category: 'Food Staples',
    unit: 'kg'
  });

  const [quotaForm, setQuotaForm] = useState({
    goodsId: '',
    quantityPerPerson: 3,
    maxPerHousehold: 15
  });

  const [msg, setMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const fetchData = async () => {
    try {
      setLoading(true);
      const [uRes, lRes, gRes, qRes] = await Promise.all([
        api.get('/users'),
        api.get('/locations'),
        api.get('/goods'),
        api.get('/quota-rules')
      ]);

      if (uRes.data.success) setUsers(uRes.data.data);
      if (lRes.data.success) setLocations(lRes.data.data);
      if (gRes.data.success) setGoods(gRes.data.data);
      if (qRes.data.success) setQuotaRules(qRes.data.data);
    } catch {
      setErrorMsg('Failed to load administrative configurations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchSecurityData = async () => {
    try {
      const [secRes, setRes] = await Promise.all([
        api.get('/distribution-management/admin/security-overview'),
        api.get('/settings')
      ]);
      if (secRes.data.success) {
        setSecurityData(secRes.data.data);
      }
      if (setRes.data.success) {
        const list = setRes.data.data || [];
        const expiry = list.find(s => s.key === 'expiryWarningDays');
        const overdue = list.find(s => s.key === 'transferOverdueDays');
        setThresholdForm({
          expiryWarningDays: expiry ? Number(expiry.value) : 30,
          transferOverdueDays: overdue ? Number(overdue.value) : 3
        });
      }
    } catch (err) {
      console.warn('Security overview fetch error:', err.message);
    }
  };

  const handleSaveThresholds = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    setMsg('');
    setErrorMsg('');
    try {
      await Promise.all([
        api.put('/settings/expiryWarningDays', { value: Number(thresholdForm.expiryWarningDays) }),
        api.put('/settings/transferOverdueDays', { value: Number(thresholdForm.transferOverdueDays) })
      ]);
      setMsg('Alert monitoring thresholds updated successfully');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to update threshold settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTriggerBackup = async (e) => {
    e.preventDefault();
    setIsBackingUp(true);
    setMsg('');
    setErrorMsg('');
    try {
      const res = await api.post('/distribution-management/admin/backup', { notes: backupNotes });
      if (res.data.success) {
        setMsg(`System database backup snapshot '${res.data.data.backupId}' created successfully (${res.data.data.recordCount} records).`);
        setBackupNotes('');
        fetchSecurityData();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to trigger database backup');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');
    const pwdCheck = validatePassword(userForm.password, userForm.username);
    if (!pwdCheck.isValid) {
      setErrorMsg(pwdCheck.message);
      return;
    }
    try {
      const res = await api.post('/users', userForm);
      if (res.data.success) {
        setMsg(`User '${userForm.username}' created successfully`);
        setShowUserModal(false);
        setUserForm({
          fullName: '',
          username: '',
          email: '',
          password: '',
          role: 'WOREDA_OFFICER',
          locationId: '',
          language: 'am',
          mustChangePassword: true
        });
        fetchData();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to create user');
    }
  };

  const handleToggleUserStatus = async (targetUser) => {
    const newStatus = targetUser.status === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/users/${targetUser._id}/status`, { status: newStatus });
      fetchData();
    } catch (err) {
      alert('Failed to update user status');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!selectedUserForReset) return;
    setMsg('');
    setErrorMsg('');
    const pwdCheck = validatePassword(resetPasswordValue, selectedUserForReset.username);
    if (!pwdCheck.isValid) {
      setErrorMsg(pwdCheck.message);
      return;
    }
    try {
      const res = await api.post(`/users/${selectedUserForReset._id}/reset-password`, {
        newPassword: resetPasswordValue
      });
      if (res.data.success) {
        setMsg(`Password for user '${selectedUserForReset.username}' was reset successfully`);
        setShowResetModal(false);
        setResetPasswordValue('');
        setSelectedUserForReset(null);
        fetchData();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to reset password');
    }
  };

  const handleUnlockUser = async (targetUser) => {
    try {
      await api.patch(`/users/${targetUser._id}/status`, { unlock: true });
      fetchData();
    } catch {
      alert('Failed to unlock user');
    }
  };

  const handleCreateOffice = async (e) => {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');
    try {
      const res = await api.post('/locations', officeForm);
      if (res.data.success) {
        setMsg(`Office '${officeForm.name}' created successfully`);
        setShowOfficeModal(false);
        setOfficeForm({ name: '', nameAm: '', code: '', type: 'kebele', parentId: '' });
        fetchData();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to create office');
    }
  };

  const handleCreateGood = async (e) => {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');
    try {
      const res = await api.post('/goods', goodForm);
      if (res.data.success) {
        setMsg(`Good '${goodForm.name}' registered successfully`);
        setShowGoodModal(false);
        setGoodForm({ name: '', nameAm: '', category: 'Food Staples', unit: 'kg' });
        fetchData();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to register good');
    }
  };

  const handleSaveQuota = async (e) => {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');
    try {
      const res = await api.post('/quota-rules', quotaForm);
      if (res.data.success) {
        setMsg('Quota rule updated successfully');
        setShowQuotaModal(false);
        fetchData();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save quota rule');
    }
  };

  return (
    <div>
      <div className="page-header-banner">
        <div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700 }}>
            {t('admin.title', 'System Administration Console')}
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {t('admin.subtitle', 'Users, administrative office tiers, essential goods catalog, and family quota rules')}
          </p>
        </div>
      </div>

      {msg && (
        <div style={{ background: '#dcfce7', color: '#15803d', padding: '0.75rem', borderRadius: '6px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle size={18} /> {msg}
        </div>
      )}

      {errorMsg && (
        <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '6px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={18} /> {errorMsg}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
        <button
          onClick={() => handleTabChange('users')}
          className={`btn ${activeTab === 'users' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <ShieldCheck size={16} /> Users & Roles ({users.length})
        </button>
        <button
          onClick={() => handleTabChange('offices')}
          className={`btn ${activeTab === 'offices' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <MapPin size={16} /> Administrative Offices ({locations.length})
        </button>
        <button
          onClick={() => handleTabChange('goods')}
          className={`btn ${activeTab === 'goods' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <Package size={16} /> Goods Catalog ({goods.length})
        </button>
        <button
          onClick={() => handleTabChange('quotas')}
          className={`btn ${activeTab === 'quotas' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <Layers size={16} /> Quota Allocation Rules ({quotaRules.length})
        </button>
        <button
          onClick={() => handleTabChange('security')}
          className={`btn ${activeTab === 'security' ? 'btn-primary' : 'btn-secondary'}`}
        >
          <Database size={16} /> Platform Security & Backups
        </button>
      </div>

      {/* Tab 1: Users */}
      {activeTab === 'users' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <button onClick={() => setShowUserModal(true)} className="btn btn-primary btn-sm">
              <UserPlus size={16} /> Create User Account
            </button>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Full Name</th>
                  <th>Username</th>
                  <th>Assigned Role</th>
                  <th>Assigned Office</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u._id}>
                    <td><strong>{u.fullName}</strong></td>
                    <td><code>{u.username}</code></td>
                    <td><span className="badge badge-info">{u.role?.toUpperCase()}</span></td>
                    <td>{u.locationId?.name || 'System-Wide'}</td>
                    <td>
                      <span className={`badge ${u.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                        {u.status?.toUpperCase()}
                      </span>
                      {u.lockedUntil && new Date(u.lockedUntil) > new Date() && (
                        <span className="badge badge-danger" style={{ marginLeft: '4px' }}>LOCKED</span>
                      )}
                      {u.mustChangePassword && (
                        <span className="badge badge-warning" style={{ marginLeft: '4px', background: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                          RESET PENDING
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button
                          onClick={() => handleToggleUserStatus(u)}
                          className={`btn btn-sm ${u.status === 'active' ? 'btn-secondary' : 'btn-success'}`}
                        >
                          {u.status === 'active' ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          onClick={() => {
                            setSelectedUserForReset(u);
                            setResetPasswordValue('');
                            setShowResetModal(true);
                          }}
                          className="btn btn-secondary btn-sm"
                          title="Reset user password"
                        >
                          <Key size={14} /> Reset
                        </button>
                        {u.lockedUntil && new Date(u.lockedUntil) > new Date() && (
                          <button
                            onClick={() => handleUnlockUser(u)}
                            className="btn btn-primary btn-sm"
                            title="Unlock account"
                          >
                            <Unlock size={14} /> Unlock
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Offices */}
      {activeTab === 'offices' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <button onClick={() => setShowOfficeModal(true)} className="btn btn-primary btn-sm">
              <PlusCircle size={16} /> Add Office Unit
            </button>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Office Name</th>
                  <th>Amharic Name</th>
                  <th>Code</th>
                  <th>Tier Level</th>
                  <th>Parent Office</th>
                </tr>
              </thead>
              <tbody>
                {locations.map(loc => (
                  <tr key={loc._id}>
                    <td><strong>{loc.name}</strong></td>
                    <td>{loc.nameAm}</td>
                    <td><code>{loc.code}</code></td>
                    <td><span className="badge badge-info">{loc.type?.toUpperCase()}</span></td>
                    <td>{loc.parentId?.name || 'Top Tier (Zone)'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Goods */}
      {activeTab === 'goods' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <button onClick={() => setShowGoodModal(true)} className="btn btn-primary btn-sm">
              <PlusCircle size={16} /> Register New Good
            </button>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Commodity</th>
                  <th>Amharic Name</th>
                  <th>Category</th>
                  <th>Unit of Measure</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {goods.map(g => (
                  <tr key={g._id}>
                    <td><strong>{g.name}</strong></td>
                    <td>{g.nameAm}</td>
                    <td>{g.category}</td>
                    <td><code>{g.unit}</code></td>
                    <td><span className="badge badge-success">{g.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Quota Rules */}
      {activeTab === 'quotas' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <button onClick={() => setShowQuotaModal(true)} className="btn btn-primary btn-sm">
              <PlusCircle size={16} /> Define / Edit Quota Rule
            </button>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Commodity</th>
                  <th>Monthly Allowance Per Person</th>
                  <th>Max Cap Per Household</th>
                  <th>Distribution Cycle</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {quotaRules.map(qr => (
                  <tr key={qr._id}>
                    <td><strong>{qr.goodsId?.name}</strong></td>
                    <td><strong>{qr.quantityPerPerson} {qr.goodsId?.unit}</strong> / person</td>
                    <td><strong>{qr.maxPerHousehold} {qr.goodsId?.unit}</strong> maximum</td>
                    <td>{qr.periodType}</td>
                    <td><span className="badge badge-success">ACTIVE</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 5: Platform Security & Backups */}
      {activeTab === 'security' && (
        <div>
          {/* Security KPI Cards */}
          <div className="grid-cards" style={{ marginBottom: '1.5rem' }}>
            <div className="card">
              <span className="card-label">Total System Accounts</span>
              <div className="card-value" style={{ color: '#1e3a8a' }}>
                {securityData?.totalUsers || users.length}
              </div>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Provisioned across North Shewa</span>
            </div>

            <div className="card">
              <span className="card-label">Active Staff Sessions</span>
              <div className="card-value" style={{ color: '#16a34a' }}>
                {securityData?.activeUsers || users.filter(u => u.status === 'active').length}
              </div>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Role-Based Access Control</span>
            </div>

            <div className="card">
              <span className="card-label">Temporary Passwords (Forced Reset)</span>
              <div className="card-value" style={{ color: '#d97706' }}>
                {securityData?.pendingPasswordChange || users.filter(u => u.mustChangePassword).length}
              </div>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>mustChangePassword = true</span>
            </div>

            <div className="card">
              <span className="card-label">Locked Accounts</span>
              <div className="card-value" style={{ color: securityData?.lockedUsers > 0 ? '#b91c1c' : '#16a34a' }}>
                {securityData?.lockedUsers || 0}
              </div>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>After 5 failed attempts</span>
            </div>
          </div>

          {/* Alert & Monitoring Thresholds (BR-14) */}
          <div className="card" style={{ padding: '1.5rem', background: '#fff', marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.35rem', color: '#1e3a8a' }}>
              Alert & Monitoring Thresholds (BR-14)
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
              Configure automated rule thresholds used by the daily alert scanner.
            </p>
            <form onSubmit={handleSaveThresholds} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div className="form-group" style={{ marginBottom: 0, minWidth: '220px' }}>
                <label>Expiry Warning Window (Days)</label>
                <input
                  type="number"
                  min="1"
                  max="365"
                  className="form-control"
                  value={thresholdForm.expiryWarningDays}
                  onChange={(e) => setThresholdForm({ ...thresholdForm, expiryWarningDays: e.target.value })}
                  required
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0, minWidth: '220px' }}>
                <label>Overdue In-Transit Threshold (Days)</label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  className="form-control"
                  value={thresholdForm.transferOverdueDays}
                  onChange={(e) => setThresholdForm({ ...thresholdForm, transferOverdueDays: e.target.value })}
                  required
                />
              </div>
              <button type="submit" disabled={savingSettings} className="btn btn-primary">
                {savingSettings ? 'Saving...' : 'Save Thresholds'}
              </button>
            </form>
          </div>

          {/* Database Backup Section */}
          <div className="card" style={{ padding: '1.5rem', background: '#fff', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: '#1e3a8a' }}>
                  System-Wide Database Backups & Snapshots
                </h3>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                  Full snapshot of MongoDB collections: locations, users, goods, beneficiaries, stores, distribution cycles, and audit logs.
                </p>
              </div>
            </div>

            <form onSubmit={handleTriggerBackup} style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="form-control"
                placeholder="Optional backup notes (e.g. Pre-distribution cycle snapshot)"
                value={backupNotes}
                onChange={(e) => setBackupNotes(e.target.value)}
                style={{ flex: 1, minWidth: '280px' }}
              />
              <button
                type="submit"
                disabled={isBackingUp}
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap' }}
              >
                <Database size={16} />
                <span>{isBackingUp ? 'Generating Backup...' : 'Trigger Database Backup'}</span>
              </button>
            </form>

            <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.75rem' }}>
              Recent Database Backup Snapshots
            </h4>
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Backup Snapshot ID</th>
                    <th>Timestamp</th>
                    <th>Triggered By</th>
                    <th>Records Count</th>
                    <th>Estimated Size</th>
                    <th>Checksum (SHA-256)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(securityData?.recentBackups && securityData.recentBackups.length > 0) ? (
                    securityData.recentBackups.map(b => (
                      <tr key={b._id}>
                        <td><code>{b.backupId}</code></td>
                        <td>{new Date(b.createdAt).toLocaleString()}</td>
                        <td>{b.triggeredByName}</td>
                        <td><strong>{b.recordCount?.toLocaleString()}</strong> records</td>
                        <td>{(b.sizeBytes / 1024).toFixed(1)} KB</td>
                        <td><small><code>{b.checksumSha256?.substring(0, 16)}...</code></small></td>
                        <td><span className="badge badge-success">{b.status?.toUpperCase()}</span></td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="7" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                        No database backup snapshots recorded yet. Trigger a backup above to create the first snapshot.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Security & Audit Events */}
          <div className="card" style={{ padding: '1.5rem', background: '#fff' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1rem', color: '#1e3a8a' }}>
              Platform Security & Audit Trail
            </h3>
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Event / Action</th>
                    <th>Entity Type</th>
                    <th>User ID / Account</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {(securityData?.recentSecurityLogs && securityData.recentSecurityLogs.length > 0) ? (
                    securityData.recentSecurityLogs.map(l => (
                      <tr key={l._id}>
                        <td>{new Date(l.createdAt).toLocaleTimeString()}</td>
                        <td><span className="badge badge-info">{l.action}</span></td>
                        <td>{l.entityType}</td>
                        <td>{l.details?.username || l.userId || 'System'}</td>
                        <td><small>{JSON.stringify(l.details || {})}</small></td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                        No recent security or audit events recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create User */}
      {showUserModal && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div className="page-header-banner">
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Create User Account</h3>
              <button onClick={() => setShowUserModal(false)} className="btn btn-secondary btn-sm"><X size={16} /></button>
            </div>

            <form onSubmit={handleCreateUser}>
              <div className="form-group">
                <label>Full Name</label>
                <input
                  type="text"
                  className="form-control"
                  value={userForm.fullName}
                  onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>Username</label>
                  <input
                    type="text"
                    className="form-control"
                    value={userForm.username}
                    onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Password</label>
                  <input
                    type="password"
                    className="form-control"
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    required
                  />
                </div>
              </div>

              <PasswordRequirements password={userForm.password} username={userForm.username} />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>Role</label>
                  <select
                    className="form-control"
                    value={userForm.role}
                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                    required
                  >
                    <option value="WOREDA_OFFICER">Woreda / City Trade Officer (Local Admin)</option>
                    <option value="ZONE_EXPERT">Zone Expert (Business Governance)</option>
                    <option value="SYSTEM_ADMIN">System Administrator (Technical Control)</option>
                    <option value="KEBELE_OFFICER">Kebele Record Officer (Census)</option>
                    <option value="STOREKEEPER">Cooperative Storekeeper (POS Handover)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Assigned Office</label>
                  <select
                    className="form-control"
                    value={userForm.locationId}
                    onChange={(e) => setUserForm({ ...userForm, locationId: e.target.value })}
                  >
                    <option value="">System-Wide (Admin)</option>
                    {locations.map(loc => (
                      <option key={loc._id} value={loc._id}>{loc.type.toUpperCase()}: {loc.name} {loc.code ? `(${loc.code})` : ''}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ marginTop: '0.75rem', background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', margin: 0, fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={userForm.mustChangePassword !== false}
                    onChange={(e) => setUserForm({ ...userForm, mustChangePassword: e.target.checked })}
                  />
                  <strong>Force Mandatory Password Reset on First Login (mustChangePassword)</strong>
                </label>
                <p style={{ margin: '0.25rem 0 0 1.5rem', fontSize: '0.75rem', color: '#64748b' }}>
                  Assigns this password as temporary. The user will be required to set a new password on first sign-in.
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                <button type="button" onClick={() => setShowUserModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      
      {/* Modal: Reset Password */}
      {showResetModal && selectedUserForReset && (
        <div className="modal-backdrop">
          <div className="modal-content" style={{ maxWidth: '480px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Reset Password</h3>
              <button onClick={() => setShowResetModal(false)} className="btn btn-secondary btn-sm"><X size={16} /></button>
            </div>

            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Resetting password for <strong>{selectedUserForReset.fullName}</strong> (<code>{selectedUserForReset.username}</code>)
            </p>

            <form onSubmit={handleResetPassword}>
              <div className="form-group">
                <label>New Password</label>
                <input
                  type="password"
                  className="form-control"
                  value={resetPasswordValue}
                  onChange={(e) => setResetPasswordValue(e.target.value)}
                  placeholder="Enter strong new password"
                  required
                  autoFocus
                />
              </div>

              <PasswordRequirements password={resetPasswordValue} username={selectedUserForReset.username} />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                <button type="button" onClick={() => setShowResetModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Office */}
      {showOfficeModal && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Add Office Unit</h3>
              <button onClick={() => setShowOfficeModal(false)} className="btn btn-secondary btn-sm"><X size={16} /></button>
            </div>

            <form onSubmit={handleCreateOffice}>
              <div className="form-group">
                <label>Office Name (English)</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Basona Werana Woreda"
                  value={officeForm.name}
                  onChange={(e) => setOfficeForm({ ...officeForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>Office Name (Amharic)</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. ባሶና ወራና ወረዳ"
                  value={officeForm.nameAm}
                  onChange={(e) => setOfficeForm({ ...officeForm, nameAm: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>Office Code (Unique)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. WRD-BW"
                    value={officeForm.code}
                    onChange={(e) => setOfficeForm({ ...officeForm, code: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Tier Level</label>
                  <select
                    className="form-control"
                    value={officeForm.type}
                    onChange={(e) => setOfficeForm({ ...officeForm, type: e.target.value })}
                    required
                  >
                    <option value="woreda">Woreda</option>
                    <option value="kebele">Kebele</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label>Parent Office</label>
                <select
                  className="form-control"
                  value={officeForm.parentId}
                  onChange={(e) => setOfficeForm({ ...officeForm, parentId: e.target.value })}
                  required
                >
                  <option value="">Select Parent Office</option>
                  {locations.map(loc => (
                    <option key={loc._id} value={loc._id}>{loc.type.toUpperCase()}: {loc.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                <button type="button" onClick={() => setShowOfficeModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Office
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Register Good */}
      {showGoodModal && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Register Commodity</h3>
              <button onClick={() => setShowGoodModal(false)} className="btn btn-secondary btn-sm"><X size={16} /></button>
            </div>

            <form onSubmit={handleCreateGood}>
              <div className="form-group">
                <label>Name (English)</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Iodized Salt"
                  value={goodForm.name}
                  onChange={(e) => setGoodForm({ ...goodForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>Name (Amharic)</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. አዮዲን ጨው"
                  value={goodForm.nameAm}
                  onChange={(e) => setGoodForm({ ...goodForm, nameAm: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>Category</label>
                  <input
                    type="text"
                    className="form-control"
                    value={goodForm.category}
                    onChange={(e) => setGoodForm({ ...goodForm, category: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Unit of Measure</label>
                  <select
                    className="form-control"
                    value={goodForm.unit}
                    onChange={(e) => setGoodForm({ ...goodForm, unit: e.target.value })}
                    required
                  >
                    <option value="kg">kg (Kilograms)</option>
                    <option value="liter">liter (Liters)</option>
                    <option value="piece">piece (Units)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                <button type="button" onClick={() => setShowGoodModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Good
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quota Rule */}
      {showQuotaModal && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Configure Family Quota Rule</h3>
              <button onClick={() => setShowQuotaModal(false)} className="btn btn-secondary btn-sm"><X size={16} /></button>
            </div>

            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Formula (BR-09): <code>allowed = min(qtyPerPerson * familySize, maxPerHousehold)</code>
            </p>

            <form onSubmit={handleSaveQuota}>
              <div className="form-group">
                <label>Select Commodity</label>
                <select
                  className="form-control"
                  value={quotaForm.goodsId}
                  onChange={(e) => setQuotaForm({ ...quotaForm, goodsId: e.target.value })}
                  required
                >
                  <option value="">-- Choose Commodity --</option>
                  {goods.map(g => (
                    <option key={g._id} value={g._id}>{g.name} ({g.unit})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>Quantity Per Person</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    className="form-control"
                    value={quotaForm.quantityPerPerson}
                    onChange={(e) => setQuotaForm({ ...quotaForm, quantityPerPerson: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Maximum Per Household Cap</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    className="form-control"
                    value={quotaForm.maxPerHousehold}
                    onChange={(e) => setQuotaForm({ ...quotaForm, maxPerHousehold: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                <button type="button" onClick={() => setShowQuotaModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save Quota Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
