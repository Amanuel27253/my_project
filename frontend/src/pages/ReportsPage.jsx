import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../api/client';
import { Printer, Filter, Download, RotateCcw, Package, Send, Users, ArrowRightLeft } from 'lucide-react';
import { HorizontalBarChart, DonutStatusChart } from '../components/AnalyticsCharts';

export const ReportsPage = () => {
  const { t } = useTranslation();

  const [reportType, setReportType] = useState('inventory'); // 'inventory' | 'distribution' | 'beneficiaries' | 'movements'
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Dropdown options & filter state
  const [locations, setLocations] = useState([]);
  const [goodsList, setGoodsList] = useState([]);
  const [filters, setFilters] = useState({
    locationId: '',
    goodsId: '',
    startDate: '',
    endDate: '',
    status: '',
    type: ''
  });

  useEffect(() => {
    const loadMetadata = async () => {
      try {
        const [locRes, gRes] = await Promise.all([
          api.get('/locations'),
          api.get('/goods')
        ]);
        if (locRes.data.success) setLocations(locRes.data.data || []);
        if (gRes.data.success) setGoodsList(gRes.data.data || []);
      } catch {
        // ignore metadata load error
      }
    };
    loadMetadata();
  }, []);

  const fetchReport = async (activeFilters = filters) => {
    try {
      setLoading(true);
      setErrorMsg('');

      const params = {};
      if (reportType === 'inventory') {
        if (activeFilters.locationId) params.locationId = activeFilters.locationId;
        if (activeFilters.goodsId) params.goodsId = activeFilters.goodsId;
      } else if (reportType === 'distribution') {
        if (activeFilters.locationId) params.kebeleId = activeFilters.locationId;
        if (activeFilters.goodsId) params.goodsId = activeFilters.goodsId;
        if (activeFilters.startDate) params.startDate = activeFilters.startDate;
        if (activeFilters.endDate) params.endDate = activeFilters.endDate;
      } else if (reportType === 'beneficiaries') {
        if (activeFilters.locationId) {
          const loc = locations.find(l => l._id === activeFilters.locationId);
          if (loc?.type === 'woreda') params.woredaId = activeFilters.locationId;
          else params.kebeleId = activeFilters.locationId;
        }
        if (activeFilters.status) params.status = activeFilters.status;
      } else if (reportType === 'movements') {
        if (activeFilters.locationId) params.locationId = activeFilters.locationId;
        if (activeFilters.goodsId) params.goodsId = activeFilters.goodsId;
        if (activeFilters.type) params.type = activeFilters.type;
        if (activeFilters.startDate) params.startDate = activeFilters.startDate;
        if (activeFilters.endDate) params.endDate = activeFilters.endDate;
      }

      const endpointMap = {
        inventory: '/reports/inventory',
        distribution: '/reports/distribution',
        beneficiaries: '/reports/beneficiaries',
        movements: '/reports/movements'
      };

      const res = await api.get(endpointMap[reportType], { params });
      if (res.data.success) {
        setData(res.data.data);
      }
    } catch {
      setErrorMsg('Failed to load report data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [reportType]);

  const handleResetFilters = () => {
    const empty = { locationId: '', goodsId: '', startDate: '', endDate: '', status: '', type: '' };
    setFilters(empty);
    fetchReport(empty);
  };

  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const handleExportCsv = () => {
    if (!data) return;
    let headers = [];
    let rows = [];

    if (reportType === 'inventory' && Array.isArray(data)) {
      headers = ['Office', 'Office Type', 'Commodity', 'Batch Number', 'Quantity', 'Unit', 'Expiry Date', 'Status'];
      rows = data.map(r => [
        r.locationId?.name || '',
        r.locationId?.type || '',
        r.goodsId?.name || '',
        r.batchNumber,
        r.quantity,
        r.goodsId?.unit || '',
        r.expiryDate ? new Date(r.expiryDate).toISOString().split('T')[0] : '',
        r.status
      ]);
    } else if (reportType === 'distribution' && data.distributions) {
      headers = ['Receipt No', 'Household Head', 'ID Number', 'Kebele', 'Period', 'Items', 'Date'];
      rows = data.distributions.map(d => [
        d.receiptNo,
        d.beneficiaryId?.headName || '',
        d.beneficiaryId?.idNumber || '',
        d.kebeleId?.name || '',
        d.periodKey,
        (d.items || []).map(i => `${i.goodsId?.name || ''}: ${i.quantity} ${i.goodsId?.unit || ''}`).join(' | '),
        d.distributedAt ? new Date(d.distributedAt).toISOString().split('T')[0] : ''
      ]);
    } else if (reportType === 'beneficiaries' && data.beneficiaries) {
      headers = ['Household Head', 'ID Number', 'Phone', 'Kebele', 'Woreda', 'Family Size', 'Status'];
      rows = data.beneficiaries.map(b => [
        b.headName,
        b.idNumber,
        b.phone,
        b.kebeleId?.name || '',
        b.woredaId?.name || '',
        b.familySize,
        b.status
      ]);
    } else if (reportType === 'movements' && data.movements) {
      headers = ['Date', 'Office', 'Commodity', 'Batch', 'Type', 'Qty Change', 'Balance After', 'Reason', 'Actor'];
      rows = data.movements.map(m => [
        m.createdAt ? new Date(m.createdAt).toISOString() : '',
        m.locationId?.name || '',
        m.goodsId?.name || '',
        m.batchNumber,
        m.type,
        m.quantityChange,
        m.balanceAfter,
        m.reason || '',
        m.createdBy?.fullName || m.createdBy?.username || ''
      ]);
    }

    if (headers.length === 0) return;

    const csvContent = '\uFEFF' + [
      headers.map(escapeCsv).join(','),
      ...rows.map(row => row.map(escapeCsv).join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `north-shewa-${reportType}-report-${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="page-header-banner no-print">
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>
            {t('reports.title', 'Administrative Reports & Transparency Analytics')}
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {t('reports.subtitle', 'Filterable reports and Excel/CSV or PDF exports for North Shewa Zone, Woredas, and Kebeles')}
          </p>
        </div>

        <div className="banner-actions">
          <button onClick={handleExportCsv} className="btn btn-success" disabled={!data || loading}>
            <Download size={16} /> {t('reports.exportCsv', 'Export CSV (Excel)')}
          </button>
          <button onClick={() => window.print()} className="btn btn-secondary">
            <Printer size={16} /> {t('reports.printPdf', 'Print / Save PDF')}
          </button>
        </div>
      </div>

      {/* Report Type Segmented Tabs */}
      <div className="tab-bar no-print">
        <button
          type="button"
          onClick={() => setReportType('inventory')}
          className={`tab-pill ${reportType === 'inventory' ? 'active' : ''}`}
        >
          <Package size={15} /> {t('reports.inventoryTab', 'Inventory & Warehouse')}
        </button>
        <button
          type="button"
          onClick={() => setReportType('distribution')}
          className={`tab-pill ${reportType === 'distribution' ? 'active' : ''}`}
        >
          <Send size={15} /> {t('reports.distributionTab', 'Distribution Volume')}
        </button>
        <button
          type="button"
          onClick={() => setReportType('beneficiaries')}
          className={`tab-pill ${reportType === 'beneficiaries' ? 'active' : ''}`}
        >
          <Users size={15} /> {t('reports.beneficiariesTab', 'Beneficiaries Demographics')}
        </button>
        <button
          type="button"
          onClick={() => setReportType('movements')}
          className={`tab-pill ${reportType === 'movements' ? 'active' : ''}`}
        >
          <ArrowRightLeft size={15} /> {t('reports.movementsTab', 'Stock Movements Ledger')}
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="card no-print" style={{ padding: '1rem', marginBottom: '1.25rem', display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 600 }}>
          <Filter size={15} /> Filters:
        </div>

        <select
          className="form-control"
          style={{ width: 'auto', minWidth: '190px' }}
          value={filters.locationId}
          onChange={(e) => setFilters({ ...filters, locationId: e.target.value })}
        >
          <option value="">All Accessible Offices</option>
          {locations
            .filter(l => reportType === 'distribution' ? l.type === 'kebele' : true)
            .map(loc => (
              <option key={loc._id} value={loc._id}>
                {loc.type.toUpperCase()}: {loc.name}
              </option>
            ))}
        </select>

        {reportType !== 'beneficiaries' && (
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '170px' }}
            value={filters.goodsId}
            onChange={(e) => setFilters({ ...filters, goodsId: e.target.value })}
          >
            <option value="">All Commodities</option>
            {goodsList.map(g => (
              <option key={g._id} value={g._id}>{g.name}</option>
            ))}
          </select>
        )}

        {reportType === 'beneficiaries' && (
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '160px' }}
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          >
            <option value="">All Statuses</option>
            <option value="verified">Verified</option>
            <option value="registered">Pending Verification</option>
            <option value="suspended">Suspended</option>
          </select>
        )}

        {reportType === 'movements' && (
          <select
            className="form-control"
            style={{ width: 'auto', minWidth: '170px' }}
            value={filters.type}
            onChange={(e) => setFilters({ ...filters, type: e.target.value })}
          >
            <option value="">All Movement Types</option>
            <option value="receipt">Supplier Receipt</option>
            <option value="transfer_out">Transfer Out</option>
            <option value="transfer_in">Transfer In</option>
            <option value="distribution">Distribution</option>
            <option value="adjustment">Adjustment</option>
            <option value="write_off">Write-Off</option>
          </select>
        )}

        {(reportType === 'distribution' || reportType === 'movements') && (
          <>
            <input
              type="date"
              className="form-control"
              style={{ width: 'auto' }}
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              title="From Date"
            />
            <input
              type="date"
              className="form-control"
              style={{ width: 'auto' }}
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              title="To Date"
            />
          </>
        )}

        <button type="button" onClick={() => fetchReport()} className="btn btn-primary btn-sm">
          Apply Filters
        </button>
        <button type="button" onClick={handleResetFilters} className="btn btn-secondary btn-sm">
          <RotateCcw size={14} /> Reset
        </button>
      </div>

      {errorMsg && (
        <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.75rem', borderRadius: '6px', marginBottom: '1rem' }}>
          {errorMsg}
        </div>
      )}

      {/* Printable Report Content */}
      <div className="printable-document">
        <div style={{ display: 'none' }} className="print-header">
          <h2 style={{ textAlign: 'center' }}>North Shewa Zone Administration — Official Report</h2>
          <p style={{ textAlign: 'center', fontSize: '0.85rem', marginBottom: '1rem' }}>
            Report Type: {reportType.toUpperCase()} • Generated on {new Date().toLocaleString()}
          </p>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem' }}>Generating report...</div>
        ) : (
          <div>
            {/* 1. Inventory Report */}
            {reportType === 'inventory' && Array.isArray(data) && (
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Office</th>
                      <th>Office Type</th>
                      <th>Commodity</th>
                      <th>Batch</th>
                      <th>Quantity</th>
                      <th>Expiry Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.length === 0 ? (
                      <tr><td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No inventory records match these filters.</td></tr>
                    ) : (
                      data.map((row) => (
                        <tr key={row._id}>
                          <td><strong>{row.locationId?.name}</strong></td>
                          <td><span className="badge badge-info">{row.locationId?.type?.toUpperCase()}</span></td>
                          <td>{row.goodsId?.name} {row.goodsId?.nameAm ? `(${row.goodsId?.nameAm})` : ''}</td>
                          <td><code>{row.batchNumber}</code></td>
                          <td><strong>{row.quantity.toLocaleString()} {row.goodsId?.unit}</strong></td>
                          <td>{new Date(row.expiryDate).toLocaleDateString()}</td>
                          <td><span className="badge badge-success">{row.status}</span></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* 2. Distribution Report */}
            {reportType === 'distribution' && data && (
              <div>
                <div className="grid-cards">
                  <div className="card">
                    <div className="card-title">Total Distributions</div>
                    <div className="card-value">{data.totalDistributions}</div>
                  </div>
                  {data.totalsByGoods?.map((g, idx) => (
                    <div key={idx} className="card">
                      <div className="card-title">{g.goodsName} Distributed</div>
                      <div className="card-value" style={{ color: 'var(--primary)' }}>
                        {g.totalQuantity.toLocaleString()} <span style={{ fontSize: '0.9rem' }}>{g.unit}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {data.totalsByGoods && data.totalsByGoods.length > 0 && (
                  <div style={{ marginBottom: '1.25rem' }}>
                    <HorizontalBarChart
                      title="Distribution Volume by Commodity"
                      subtitle="Aggregated quantities issued for the selected filters"
                      items={data.totalsByGoods.map((g, idx) => ({
                        label: g.goodsName,
                        value: g.totalQuantity,
                        unit: g.unit,
                        color: ['#1e3a8a', '#16a34a', '#d97706', '#0284c7'][idx % 4]
                      }))}
                    />
                  </div>
                )}

                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>Receipt No</th>
                        <th>Household Head</th>
                        <th>Kebele Office</th>
                        <th>Period</th>
                        <th>Items Distributed</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!data.distributions || data.distributions.length === 0 ? (
                        <tr><td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No distribution records match these filters.</td></tr>
                      ) : (
                        data.distributions.map((d) => (
                          <tr key={d._id}>
                            <td><code>{d.receiptNo}</code></td>
                            <td><strong>{d.beneficiaryId?.headName}</strong></td>
                            <td>{d.kebeleId?.name}</td>
                            <td>{d.periodKey}</td>
                            <td>
                              {d.items?.map((item, idx) => (
                                <span key={idx} style={{ display: 'inline-block', marginRight: '8px' }}>
                                  {item.goodsId?.name}: <strong>{item.quantity} {item.goodsId?.unit}</strong>
                                </span>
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

            {/* 3. Beneficiaries Report */}
            {reportType === 'beneficiaries' && data && (
              <div>
                <div className="grid-cards">
                  <div className="card">
                    <div className="card-title">Total Registered Households</div>
                    <div className="card-value">{data.summary?.totalHouseholds}</div>
                  </div>
                  <div className="card">
                    <div className="card-title">Total Citizens Served</div>
                    <div className="card-value" style={{ color: 'var(--primary)' }}>{data.summary?.totalIndividualsServed}</div>
                  </div>
                  <div className="card">
                    <div className="card-title">Verified Eligible</div>
                    <div className="card-value" style={{ color: 'var(--success)' }}>{data.summary?.byStatus?.verified}</div>
                  </div>
                  <div className="card">
                    <div className="card-title">Pending Verification</div>
                    <div className="card-value" style={{ color: 'var(--warning)' }}>{data.summary?.byStatus?.registered}</div>
                  </div>
                </div>

                {data.summary?.byStatus && (
                  <div style={{ marginBottom: '1.25rem' }}>
                    <DonutStatusChart
                      title="Beneficiary Verification Breakdown"
                      subtitle="Eligible vs. pending vs. suspended households"
                      segments={[
                        { label: 'Verified Eligible', value: data.summary.byStatus.verified || 0, color: '#16a34a' },
                        { label: 'Pending Verification', value: data.summary.byStatus.registered || 0, color: '#f59e0b' },
                        { label: 'Suspended', value: data.summary.byStatus.suspended || 0, color: '#dc2626' }
                      ]}
                    />
                  </div>
                )}

                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>Household Head</th>
                        <th>ID Number</th>
                        <th>Kebele</th>
                        <th>Woreda</th>
                        <th>Family Size</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!data.beneficiaries || data.beneficiaries.length === 0 ? (
                        <tr><td colSpan="6" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No beneficiary households match these filters.</td></tr>
                      ) : (
                        data.beneficiaries.map((b) => (
                          <tr key={b._id}>
                            <td><strong>{b.headName}</strong></td>
                            <td><code>{b.idNumber}</code></td>
                            <td>{b.kebeleId?.name}</td>
                            <td>{b.woredaId?.name}</td>
                            <td><strong>{b.familySize}</strong> people</td>
                            <td><span className={`badge ${b.status === 'verified' ? 'badge-success' : b.status === 'suspended' ? 'badge-danger' : 'badge-warning'}`}>{b.status}</span></td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 4. Stock Movements Ledger Report */}
            {reportType === 'movements' && data && (
              <div>
                <div className="grid-cards">
                  <div className="card">
                    <div className="card-title">Total Ledger Entries</div>
                    <div className="card-value">{data.summary?.totalMovements || 0}</div>
                  </div>
                  <div className="card">
                    <div className="card-title">Total Inbound Volume</div>
                    <div className="card-value" style={{ color: 'var(--success)' }}>+{(data.summary?.totalIn || 0).toLocaleString()}</div>
                  </div>
                  <div className="card">
                    <div className="card-title">Total Outbound Volume</div>
                    <div className="card-value" style={{ color: 'var(--danger)' }}>-{(data.summary?.totalOut || 0).toLocaleString()}</div>
                  </div>
                </div>

                <div className="table-container">
                  <table>
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Office</th>
                        <th>Commodity</th>
                        <th>Batch</th>
                        <th>Movement Type</th>
                        <th>Change</th>
                        <th>Balance After</th>
                        <th>Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {!data.movements || data.movements.length === 0 ? (
                        <tr><td colSpan="8" style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>No stock movements match these filters.</td></tr>
                      ) : (
                        data.movements.map((m) => (
                          <tr key={m._id}>
                            <td>{new Date(m.createdAt).toLocaleString()}</td>
                            <td><strong>{m.locationId?.name}</strong></td>
                            <td>{m.goodsId?.name}</td>
                            <td><code>{m.batchNumber}</code></td>
                            <td><span className="badge badge-info">{m.type?.replace('_', ' ').toUpperCase()}</span></td>
                            <td style={{ fontWeight: 700, color: m.quantityChange >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                              {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange} {m.goodsId?.unit}
                            </td>
                            <td>{m.balanceAfter} {m.goodsId?.unit}</td>
                            <td>{m.reason || '—'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
