import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import api from '../api/client';
import {
  Users,
  UserPlus,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Search,
  X,
  ShieldCheck,
  ShieldAlert,
  History,
  Upload,
  Download
} from 'lucide-react';

export const BeneficiariesPage = () => {
  const { user, hasRole } = useAuth();
  const { t } = useTranslation();

  const [beneficiaries, setBeneficiaries] = useState([]);
  const [kebeles, setKebeles] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [kebeleFilter, setKebeleFilter] = useState('');

  // Modals
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [form, setForm] = useState({
    headName: '',
    gender: 'male',
    idType: 'fayda',
    idNumber: '',
    phone: '',
    address: '',
    kebeleId: '',
    familySize: 3
  });

  const [idChecking, setIdChecking] = useState(false);
  const [idFeedback, setIdFeedback] = useState(null);
  const [warningMsg, setWarningMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Distribution History & Quota Modal (FR-DST-05)
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyBeneficiary, setHistoryBeneficiary] = useState(null);
  const [historyData, setHistoryData] = useState({ quotas: [], distributions: [], periodKey: '' });
  const [historyLoading, setHistoryLoading] = useState(false);

  // Bulk CSV Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importKebeleId, setImportKebeleId] = useState('');
  const [importRows, setImportRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const [importReport, setImportReport] = useState(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const params = {};
      if (searchQuery) params.search = searchQuery;
      if (statusFilter) params.status = statusFilter;
      if (kebeleFilter) params.kebeleId = kebeleFilter;

      const [bRes, locRes] = await Promise.all([
        api.get('/beneficiaries', { params }),
        api.get('/locations?type=kebele')
      ]);

      if (bRes.data.success) setBeneficiaries(bRes.data.data);
      if (locRes.data.success) setKebeles(locRes.data.data);
    } catch (err) {
      setErrorMsg('Failed to load beneficiary registry');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [searchQuery, statusFilter, kebeleFilter]);

  // Check ID availability debounce / trigger
  const handleCheckId = async (idNum) => {
    if (!idNum || idNum.trim().length < 4) {
      setIdFeedback(null);
      return;
    }
    setIdChecking(true);
    try {
      const res = await api.get(`/beneficiaries/check-id?idNumber=${encodeURIComponent(idNum.trim())}`);
      setIdFeedback(res.data.data);
    } catch {
      setIdFeedback(null);
    } finally {
      setIdChecking(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setWarningMsg('');
    setSuccessMsg('');

    try {
      const kebeleId = form.kebeleId || user.location?._id || user.locationId;
      const res = await api.post('/beneficiaries', {
        ...form,
        kebeleId,
        familySize: Number(form.familySize)
      });

      if (res.data.success) {
        setSuccessMsg(`Household '${form.headName}' registered successfully.`);
        if (res.data.data.warning) {
          setWarningMsg(res.data.data.warning);
        }
        setShowRegisterModal(false);
        setForm({
          headName: '',
          gender: 'male',
          idType: 'fayda',
          idNumber: '',
          phone: '',
          address: '',
          kebeleId: '',
          familySize: 3
        });
        setIdFeedback(null);
        fetchData();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to register beneficiary');
    }
  };

  const handleVerify = async (id) => {
    try {
      await api.post(`/beneficiaries/${id}/verify`);
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to verify beneficiary');
    }
  };

  const handleSuspend = async (id) => {
    const reason = window.prompt('Enter reason for beneficiary suspension:', 'Eligibility status change');
    if (!reason) return;
    try {
      await api.post(`/beneficiaries/${id}/suspend`, { reason });
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to suspend beneficiary');
    }
  };

  const handleOpenHistory = async (beneficiary) => {
    setHistoryBeneficiary(beneficiary);
    setShowHistoryModal(true);
    setHistoryLoading(true);
    try {
      const [quotaRes, distRes] = await Promise.all([
        api.get(`/quota-rules/beneficiary/${beneficiary._id}`),
        api.get(`/distributions?beneficiaryId=${beneficiary._id}`)
      ]);
      setHistoryData({
        quotas: quotaRes.data.success ? quotaRes.data.data.quotas || [] : [],
        periodKey: quotaRes.data.success ? quotaRes.data.data.periodKey || '' : '',
        distributions: distRes.data.success ? distRes.data.data || [] : []
      });
    } catch {
      setHistoryData({ quotas: [], distributions: [], periodKey: '' });
    } finally {
      setHistoryLoading(false);
    }
  };

  const parseCsvLine = (line) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const handleCsvFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportReport(null);
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = String(evt.target?.result || '').replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
      if (lines.length < 2) {
        setImportRows([]);
        setErrorMsg('CSV file must include a header row and at least one household row.');
        return;
      }
      const headers = parseCsvLine(lines[0]).map(h => h.toLowerCase());
      const rows = lines.slice(1).map(line => {
        const cols = parseCsvLine(line);
        const get = (name) => {
          const idx = headers.indexOf(name.toLowerCase());
          return idx >= 0 ? (cols[idx] || '') : '';
        };
        return {
          headName: get('headname'),
          gender: get('gender') || 'male',
          idType: get('idtype') || 'fayda',
          idNumber: get('idnumber') || get('faydaid'),
          phone: get('phone'),
          familySize: Number(get('familysize')) || 1,
          got: get('got'),
          address: get('address')
        };
      });
      setImportRows(rows);
    };
    reader.readAsText(file);
  };

  const handleDownloadTemplate = () => {
    const csv = [
      'headName,gender,idType,idNumber,phone,familySize,got,address',
      'Abebe Kebede,male,fayda,123456789012,0911223344,4,Got 01,House 101',
      'Tigist Alemu,female,fayda,987654321098,0922334455,3,Got 02,House 205'
    ].join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'beneficiaries-import-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkImportSubmit = async (e) => {
    e.preventDefault();
    const targetKebeleId = importKebeleId || user?.location?._id || user?.locationId;
    if (!targetKebeleId) {
      setErrorMsg('Please select a target Kebele office for import');
      return;
    }
    if (importRows.length === 0) return;

    setImporting(true);
    setErrorMsg('');
    try {
      const res = await api.post('/beneficiaries/bulk-import', {
        kebeleId: targetKebeleId,
        households: importRows
      });
      if (res.data.success) {
        setImportReport(res.data.data);
        setSuccessMsg(res.data.message);
        fetchData();
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Bulk CSV import failed');
    } finally {
      setImporting(false);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'verified': return <span className="badge badge-success">Verified (Eligible)</span>;
      case 'registered': return <span className="badge badge-warning">Registered (Pending Verification)</span>;
      case 'suspended': return <span className="badge badge-danger">Suspended</span>;
      default: return <span className="badge badge-default">{status}</span>;
    }
  };

  const canManage = hasRole('SYSTEM_ADMIN', 'KEBELE_OFFICER');

  return (
    <div>
      <div className="page-header-banner">
        <div>
          <h2 style={{ fontSize: '1.3rem', fontWeight: 700 }}>
            {t('beneficiaries.title', 'Beneficiary Household Registry')}
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {t('beneficiaries.subtitle', 'Unique Fayda/Kebele ID verification, household size, and quota eligibility')}
          </p>
        </div>

        {canManage && (
          <div className="banner-actions">
            <button
              onClick={() => {
                setImportRows([]);
                setImportReport(null);
                setShowImportModal(true);
              }}
              className="btn btn-secondary"
            >
              <Upload size={16} />
              Import CSV
            </button>
            <button
              onClick={() => setShowRegisterModal(true)}
              className="btn btn-primary"
            >
              <UserPlus size={16} />
              {t('beneficiaries.register', 'Register Household')}
            </button>
          </div>
        )}
      </div>

      {successMsg && (
        <div style={{ background: '#dcfce7', color: '#15803d', padding: '0.75rem', borderRadius: '6px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle size={18} />
          {successMsg}
        </div>
      )}

      {warningMsg && (
        <div style={{ background: '#fef3c7', color: '#b45309', padding: '0.75rem', borderRadius: '6px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={18} />
          {warningMsg}
        </div>
      )}

      {errorMsg && (
        <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '6px', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={18} />
          {errorMsg}
        </div>
      )}

      {/* Search and Filters */}
      <div style={{ background: '#fff', border: '1px solid var(--border)', borderRadius: '8px', padding: '1rem', marginBottom: '1.25rem', display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={16} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="form-control"
            style={{ paddingLeft: '2rem' }}
            placeholder="Search by head name, ID number, or phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <select
          className="form-control"
          style={{ width: 'auto', minWidth: '180px' }}
          value={kebeleFilter}
          onChange={(e) => setKebeleFilter(e.target.value)}
        >
          <option value="">All Kebeles</option>
          {kebeles.map(k => (
            <option key={k._id} value={k._id}>{k.name}</option>
          ))}
        </select>

        <select
          className="form-control"
          style={{ width: 'auto', minWidth: '160px' }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="verified">Verified Only</option>
          <option value="registered">Registered (Pending)</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {/* Beneficiaries Table */}
      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Household Head</th>
              <th>ID Type & Number</th>
              <th>Phone</th>
              <th>Kebele</th>
              <th>Family Size</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan="7" style={{ textAlign: 'center', padding: '2rem' }}>Loading households...</td></tr>
            ) : beneficiaries.length === 0 ? (
              <tr><td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No beneficiary households found matching query.</td></tr>
            ) : (
              beneficiaries.map((b) => (
                <tr key={b._id}>
                  <td>
                    <strong>{b.headName}</strong>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Gender: {b.gender}</div>
                  </td>
                  <td>
                    <code>{b.idNumber}</code>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{b.idType?.toUpperCase()}</div>
                  </td>
                  <td>{b.phone}</td>
                  <td>{b.kebeleId?.name}</td>
                  <td>
                    <span style={{ fontWeight: 600 }}>{b.familySize}</span> members
                  </td>
                  <td>{getStatusBadge(b.status)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button
                        onClick={() => handleOpenHistory(b)}
                        className="btn btn-secondary btn-sm"
                        title="View monthly quota & distribution history (FR-DST-05)"
                      >
                        <History size={14} /> History
                      </button>
                      {b.status === 'registered' && (
                        <button
                          onClick={() => handleVerify(b._id)}
                          className="btn btn-success btn-sm"
                          title="Verify eligibility to receive goods"
                        >
                          <ShieldCheck size={14} /> Verify
                        </button>
                      )}
                      {b.status === 'verified' && (
                        <button
                          onClick={() => handleSuspend(b._id)}
                          className="btn btn-secondary btn-sm"
                          title="Suspend beneficiary"
                        >
                          <ShieldAlert size={14} /> Suspend
                        </button>
                      )}
                      {b.status === 'suspended' && (
                        <button
                          onClick={() => handleVerify(b._id)}
                          className="btn btn-primary btn-sm"
                          title="Reactivate beneficiary"
                        >
                          Reactivate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: Register Beneficiary */}
      {showRegisterModal && (
        <div className="modal-backdrop">
          <div className="modal-content">
            <div className="page-header-banner">
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Register Beneficiary Household</h3>
              <button onClick={() => setShowRegisterModal(false)} className="btn btn-secondary btn-sm"><X size={16} /></button>
            </div>

            <form onSubmit={handleRegister}>
              <div className="form-group">
                <label>Household Head Full Name</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. Abebe Tesfaye"
                  value={form.headName}
                  onChange={(e) => setForm({ ...form, headName: e.target.value })}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>Gender</label>
                  <select
                    className="form-control"
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    required
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Family Size (Household Members)</label>
                  <input
                    type="number"
                    min="1"
                    className="form-control"
                    value={form.familySize}
                    onChange={(e) => setForm({ ...form, familySize: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1rem' }}>
                <div className="form-group">
                  <label>ID Type</label>
                  <select
                    className="form-control"
                    value={form.idType}
                    onChange={(e) => setForm({ ...form, idType: e.target.value })}
                    required
                  >
                    <option value="fayda">Fayda ID (National)</option>
                    <option value="kebele">Kebele ID</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>ID Number (Must be globally unique)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. ETH-FAYDA-123456"
                    value={form.idNumber}
                    onChange={(e) => {
                      setForm({ ...form, idNumber: e.target.value });
                      handleCheckId(e.target.value);
                    }}
                    required
                  />
                  {idChecking && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Checking availability...</div>}
                  {idFeedback && (
                    <div style={{ fontSize: '0.75rem', marginTop: '2px', color: idFeedback.available ? 'var(--success)' : 'var(--danger)' }}>
                      {idFeedback.message}
                    </div>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label>Phone Number</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="09..."
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label>Address / House Number</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="e.g. House 24, Zone 1"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Kebele Office</label>
                <select
                  className="form-control"
                  value={form.kebeleId}
                  onChange={(e) => setForm({ ...form, kebeleId: e.target.value })}
                >
                  <option value="">Default to current user Kebele</option>
                  {kebeles.map(k => (
                    <option key={k._id} value={k._id}>{k.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.25rem' }}>
                <button type="button" onClick={() => setShowRegisterModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={idFeedback && !idFeedback.available}
                >
                  Save Registration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Beneficiary Quota & Distribution History (FR-DST-05) */}
      {showHistoryModal && historyBeneficiary && (
        <div className="modal-backdrop">
          <div className="modal-content" style={{ maxWidth: '680px' }}>
            <div className="page-header-banner">
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                  Distribution History — {historyBeneficiary.headName}
                </h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  ID: <code>{historyBeneficiary.idNumber}</code> • Family Size: <strong>{historyBeneficiary.familySize}</strong> • Cycle: <strong>{historyData.periodKey || 'Current'}</strong>
                </div>
              </div>
              <button onClick={() => setShowHistoryModal(false)} className="btn btn-secondary btn-sm">
                <X size={16} />
              </button>
            </div>

            {historyLoading ? (
              <div style={{ padding: '2rem', textAlign: 'center' }}>Loading quota & receipt history...</div>
            ) : (
              <div>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.65rem', color: '#1e3a8a' }}>
                  Current Monthly Quota Allocation
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
                  {historyData.quotas.map((q, idx) => {
                    const pct = q.allowed > 0 ? Math.min(100, Math.round((q.used / q.allowed) * 100)) : 0;
                    return (
                      <div key={idx} className="card" style={{ padding: '0.85rem' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{q.goods?.name}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                          Used <strong>{q.used}</strong> / {q.allowed} {q.goods?.unit}
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{ width: `${pct}%`, background: pct >= 100 ? 'var(--danger)' : 'var(--success)' }}
                          />
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--primary)', fontWeight: 600, marginTop: '0.25rem' }}>
                          Remaining: {q.remaining} {q.goods?.unit}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <h4 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.65rem', color: '#1e3a8a' }}>
                  Recorded Distributions ({historyData.distributions.length})
                </h4>
                <div className="table-container" style={{ marginBottom: 0 }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Receipt No</th>
                        <th>Period</th>
                        <th>Items & Batches</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyData.distributions.length === 0 ? (
                        <tr><td colSpan="4" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>No distribution records for this household yet.</td></tr>
                      ) : (
                        historyData.distributions.map(d => (
                          <tr key={d._id}>
                            <td><code>{d.receiptNo}</code></td>
                            <td>{d.periodKey}</td>
                            <td>
                              {d.items?.map((item, idx) => (
                                <div key={idx} style={{ fontSize: '0.82rem' }}>
                                  • {item.goodsId?.name}: <strong>{item.quantity} {item.goodsId?.unit}</strong> (Batch <code>{item.batchNumber}</code>)
                                </div>
                              ))}
                            </td>
                            <td>{new Date(d.distributedAt).toLocaleDateString()}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Bulk CSV Household Import */}
      {showImportModal && (
        <div className="modal-backdrop">
          <div className="modal-content" style={{ maxWidth: '720px' }}>
            <div className="page-header-banner">
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Bulk Household CSV Import</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Migrate Excel/paper census registers with automatic global Fayda ID duplicate checks
                </p>
              </div>
              <button onClick={() => setShowImportModal(false)} className="btn btn-secondary btn-sm">
                <X size={16} />
              </button>
            </div>

            <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', background: '#f8fafc', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
              <span style={{ fontSize: '0.82rem', color: '#475569' }}>
                Required columns: <code>headName, gender, idType, idNumber, phone, familySize</code>
              </span>
              <button type="button" onClick={handleDownloadTemplate} className="btn btn-secondary btn-sm">
                <Download size={14} /> Download Template
              </button>
            </div>

            <form onSubmit={handleBulkImportSubmit}>
              <div className="form-row-2col" style={{ marginBottom: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Target Kebele Office</label>
                  <select
                    className="form-control"
                    value={importKebeleId}
                    onChange={(e) => setImportKebeleId(e.target.value)}
                  >
                    <option value="">Default to current user Kebele</option>
                    {kebeles.map(k => (
                      <option key={k._id} value={k._id}>{k.name}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Select CSV File</label>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="form-control"
                    onChange={handleCsvFileChange}
                  />
                </div>
              </div>

              {importRows.length > 0 && (
                <div style={{ marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                    Preview ({importRows.length} household row(s) ready to validate)
                  </div>
                  <div className="table-container" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                    <table>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Head Name</th>
                          <th>Gender</th>
                          <th>ID Number</th>
                          <th>Phone</th>
                          <th>Size</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importRows.slice(0, 20).map((r, idx) => (
                          <tr key={idx}>
                            <td>{idx + 1}</td>
                            <td>{r.headName}</td>
                            <td>{r.gender}</td>
                            <td><code>{r.idNumber}</code></td>
                            <td>{r.phone}</td>
                            <td>{r.familySize}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {importReport && (
                <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '8px', padding: '0.85rem', marginBottom: '1rem', fontSize: '0.84rem' }}>
                  <div style={{ fontWeight: 700, color: '#15803d' }}>
                    Import Complete: {importReport.importedCount} imported, {importReport.skippedCount} skipped
                  </div>
                  {importReport.skipped?.length > 0 && (
                    <div style={{ marginTop: '0.5rem', color: '#b91c1c' }}>
                      {importReport.skipped.map((s, idx) => (
                        <div key={idx}>Row {s.row} ({s.headName} / {s.idNumber}): {s.reason}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" onClick={() => setShowImportModal(false)} className="btn btn-secondary">
                  Close
                </button>
                <button type="submit" className="btn btn-primary" disabled={importing || importRows.length === 0}>
                  <Upload size={15} /> {importing ? 'Importing...' : `Import ${importRows.length} Households`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
