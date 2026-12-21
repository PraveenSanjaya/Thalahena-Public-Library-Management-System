import React, { useEffect, useMemo, useState } from 'react';
import {
  DollarSign,
  CreditCard,
  Banknote,
  CheckCircle,
  XCircle,
  Clock,
  Search,
  Receipt,
  Eye,
  X,
  Calculator,
} from 'lucide-react';
import api from '../../services/api';
import PaymentReceiptModal from '../../components/Payments/PaymentReceiptModal';

const PaymentManagement = () => {
  const [activeTab, setActiveTab] = useState('BANK');
  const [stats, setStats] = useState({
    totalCollected: 0,
    onlinePaymentsTotal: 0,
    cashPaymentsTotal: 0,
    bankTransferApprovedTotal: 0,
    pendingVerificationCount: 0,
    approvedPaymentsCount: 0,
    rejectedPaymentsCount: 0,
    bankTransferTotalCount: 0,
  });
  const [payments, setPayments] = useState([]);
  const [bankTransfers, setBankTransfers] = useState([]);
  const [unpaidFines, setUnpaidFines] = useState([]);
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);

  // Cash payment state + live change calculator
  const [selectedCashFine, setSelectedCashFine] = useState(null);
  const [cashTendered, setCashTendered] = useState('');
  const [cashNotes, setCashNotes] = useState('');
  const [submittingCash, setSubmittingCash] = useState(false);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Inline Slip Preview Modal state
  const [slipModal, setSlipModal] = useState(null); // { payment, url, isPdf }

  // Receipt modal
  const [receiptPaymentId, setReceiptPaymentId] = useState(null);

  useEffect(() => {
    loadAll();
  }, [methodFilter, statusFilter]);

  const loadAll = async () => {
    try {
      setLoading(true);
      const [statsRes, paymentsRes, bankRes, finesRes] = await Promise.all([
        api.get('/staff/payments/stats'),
        api.get('/staff/payments', { params: { method: methodFilter, status: statusFilter, search: search || undefined } }),
        api.get('/staff/payments/bank-transfers'),
        api.get('/staff/fines', { params: { status: 'UNPAID' } }),
      ]);
      setStats(statsRes.data);
      setPayments(paymentsRes.data || []);
      setBankTransfers(bankRes.data || []);
      setUnpaidFines(finesRes.data || []);
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.message || 'Failed to load payment data.' });
    } finally {
      setLoading(false);
    }
  };

  const handleRecordCash = async (e) => {
    e.preventDefault();
    if (!selectedCashFine) return;
    const due = Number(selectedCashFine.amount);
    const tendered = Number(cashTendered);
    if (tendered < due) {
      setMessage({ type: 'error', text: `Cash tendered (LKR ${tendered.toFixed(2)}) is less than the fine amount (LKR ${due.toFixed(2)}).` });
      return;
    }

    setSubmittingCash(true);
    setMessage(null);
    try {
      const res = await api.post('/staff/payments/cash', {
        fineId: selectedCashFine.id,
        amountReceived: due,
        notes: cashNotes || (tendered > due ? `Cash tendered LKR ${tendered.toFixed(2)}, change LKR ${(tendered - due).toFixed(2)}` : 'Paid in cash at library'),
      });
      setMessage({
        type: 'success',
        text: `Cash payment confirmed! Receipt: ${res.data.receiptNumber}`,
      });
      setSelectedCashFine(null);
      setCashTendered('');
      setCashNotes('');
      setReceiptPaymentId(res.data.paymentId);
      await loadAll();
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.message || 'Failed to record cash payment.' });
    } finally {
      setSubmittingCash(false);
    }
  };

  const handleApproveBankTransfer = async (paymentId) => {
    if (!window.confirm('Confirm that the funds were verified in the library bank statement and approve this transfer?')) return;
    setMessage(null);
    try {
      const res = await api.put(`/staff/payments/bank-transfers/${paymentId}/approve`);
      setMessage({
        type: 'success',
        text: `Bank transfer approved. Receipt generated: ${res.data.receiptNumber}`,
      });
      setSlipModal(null);
      setReceiptPaymentId(res.data.paymentId);
      await loadAll();
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.message || 'Failed to approve bank transfer.' });
    }
  };

  const handleRejectBankTransfer = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setMessage(null);
    try {
      await api.put(`/staff/payments/bank-transfers/${rejectTarget.paymentId}/reject`, {
        rejectionReason,
      });
      setMessage({ type: 'success', text: 'Bank transfer rejected and member notified.' });
      setRejectTarget(null);
      setSlipModal(null);
      setRejectionReason('');
      await loadAll();
    } catch (err) {
      setMessage({ type: 'error', text: err?.response?.data?.message || 'Failed to reject bank transfer.' });
    }
  };

  const openInlineSlipModal = async (payment) => {
    try {
      const res = await api.get(`/payments/${payment.paymentId}/slip`, { responseType: 'blob' });
      const contentType = res.headers['content-type'] || '';
      const blobUrl = window.URL.createObjectURL(res.data);
      setSlipModal({
        payment,
        url: blobUrl,
        isPdf: contentType.includes('pdf'),
      });
    } catch {
      setMessage({ type: 'error', text: 'Unable to load bank receipt slip.' });
    }
  };

  const closeSlipModal = () => {
    if (slipModal?.url) URL.revokeObjectURL(slipModal.url);
    setSlipModal(null);
  };

  const pendingBankTransfers = useMemo(
    () => bankTransfers.filter((b) => b.paymentStatus === 'PENDING_VERIFICATION'),
    [bankTransfers]
  );

  const changeDue = useMemo(() => {
    if (!selectedCashFine || !cashTendered) return 0;
    return Math.max(0, Number(cashTendered) - Number(selectedCashFine.amount));
  }, [selectedCashFine, cashTendered]);

  const getBadgeClass = (status) => {
    switch (status) {
      case 'SUCCESS': return 'badge-success';
      case 'PENDING':
      case 'PENDING_VERIFICATION': return 'badge-info';
      case 'REJECTED':
      case 'FAILED': return 'badge-danger';
      default: return 'badge-secondary';
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Payment Management</h1>
        <p style={{ color: 'var(--text-muted)' }}>Verify bank transfer slips inline, record cash payments with change calculator, and audit all receipts</p>
      </div>

      {message && (
        <div
          style={{
            padding: '0.85rem 1rem',
            borderRadius: '0.5rem',
            marginBottom: '1.5rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: message.type === 'error' ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.12)',
            color: message.type === 'error' ? 'var(--danger)' : 'var(--success)',
            fontWeight: 500,
          }}
        >
          <span>{message.text}</span>
          <button type="button" onClick={() => setMessage(null)} style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* Summary Stats */}
      <div className="stat-grid">
        <div className="premium-card" style={{ borderLeft: '4px solid var(--success)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Total Collected</p>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--success)' }}>
                LKR {Number(stats.totalCollected || 0).toFixed(2)}
              </h3>
            </div>
            <DollarSign size={28} color="var(--success)" />
          </div>
        </div>

        <div className="premium-card" style={{ borderLeft: '4px solid var(--primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Online (PayHere)</p>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                LKR {Number(stats.onlinePaymentsTotal || 0).toFixed(2)}
              </h3>
            </div>
            <CreditCard size={28} color="var(--primary)" />
          </div>
        </div>

        <div className="premium-card" style={{ borderLeft: '4px solid #059669' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Cash Payments</p>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                LKR {Number(stats.cashPaymentsTotal || 0).toFixed(2)}
              </h3>
            </div>
            <Banknote size={28} color="#059669" />
          </div>
        </div>

        <div className="premium-card" style={{ borderLeft: '4px solid #f59e0b', cursor: 'pointer' }} onClick={() => setActiveTab('BANK')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>Pending Verification</p>
              <h3 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#d97706' }}>
                {stats.pendingVerificationCount}
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Approved: {stats.approvedPaymentsCount} · Rejected: {stats.rejectedPaymentsCount}
              </p>
            </div>
            <Clock size={28} color="#d97706" />
          </div>
        </div>
      </div>

      {/* Interactive Tabs */}
      <div className="premium-card" style={{ marginBottom: '1.5rem', padding: '0.85rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setActiveTab('BANK')}
          className={`btn ${activeTab === 'BANK' ? 'btn-primary' : 'btn-secondary'}`}
          data-testid="tab-bank-verification"
        >
          Bank Transfer Verification ({pendingBankTransfers.length} pending)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('CASH')}
          className={`btn ${activeTab === 'CASH' ? 'btn-primary' : 'btn-secondary'}`}
          data-testid="tab-record-cash"
        >
          Record Cash Payment ({unpaidFines.length} unpaid)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ALL')}
          className={`btn ${activeTab === 'ALL' ? 'btn-primary' : 'btn-secondary'}`}
        >
          All Payments ({payments.length})
        </button>
      </div>

      {/* TAB: Bank Transfer Verification */}
      {activeTab === 'BANK' && (
        <div className="premium-card">
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1rem' }}>Bank Transfer Verification Queue</h3>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Bank & Reference</th>
                  <th>Date</th>
                  <th>Fines</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {bankTransfers.map((b) => (
                  <tr key={b.paymentId}>
                    <td>{b.memberName} ({b.memberUsername})</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{b.bankName}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Ref: {b.bankReference}</div>
                      {b.rejectionReason && <div style={{ fontSize: '0.75rem', color: 'var(--danger)' }}>Reason: {b.rejectionReason}</div>}
                    </td>
                    <td>{b.transactionDate || '-'}</td>
                    <td style={{ fontSize: '0.825rem' }}>{(b.fineDescriptions || []).join(', ')}</td>
                    <td style={{ fontWeight: 700 }}>{b.currency} {Number(b.amount).toFixed(2)}</td>
                    <td><span className={`badge ${getBadgeClass(b.paymentStatus)}`}>{b.paymentStatus}</span></td>
                    <td style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {b.hasReceiptSlip && (
                        <button type="button" className="btn-secondary" onClick={() => openInlineSlipModal(b)} style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Eye size={13} /> Inspect Slip
                        </button>
                      )}
                      {b.paymentStatus === 'PENDING_VERIFICATION' && (
                        <>
                          <button type="button" className="btn-success" onClick={() => handleApproveBankTransfer(b.paymentId)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <CheckCircle size={13} /> Approve
                          </button>
                          <button type="button" className="btn-danger" onClick={() => { setRejectTarget(b); setRejectionReason(''); }} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <XCircle size={13} /> Reject
                          </button>
                        </>
                      )}
                      {b.receiptAvailable && (
                        <button type="button" className="btn-success" onClick={() => setReceiptPaymentId(b.paymentId)}>
                          Receipt
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {bankTransfers.length === 0 && (
                  <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No bank transfer requests submitted yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: Record Cash Payment with Interactive Change Calculator */}
      {activeTab === 'CASH' && (
        <div className="premium-card">
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1rem' }}>Unpaid Fines — Click a Row to Collect Cash</h3>
          <div style={{ overflowX: 'auto', marginBottom: '1.5rem' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Fine ID</th>
                  <th>Member</th>
                  <th>Book</th>
                  <th>Return Date</th>
                  <th>Outstanding (LKR)</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {unpaidFines.map((f) => {
                  const active = selectedCashFine?.id === f.id;
                  return (
                    <tr
                      key={f.id}
                      onClick={() => { setSelectedCashFine(f); setCashTendered(Number(f.amount).toFixed(2)); setCashNotes(''); }}
                      style={{ cursor: 'pointer', background: active ? 'rgba(16,185,129,0.08)' : 'transparent' }}
                    >
                      <td style={{ fontWeight: 600 }}>#{f.id}</td>
                      <td>{f.memberName}</td>
                      <td>{f.bookTitle}</td>
                      <td>{f.returnDate || '-'}</td>
                      <td style={{ fontWeight: 700, color: 'var(--danger)' }}>LKR {Number(f.amount).toFixed(2)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCashFine(f);
                            setCashTendered(Number(f.amount).toFixed(2));
                            setCashNotes('');
                          }}
                        >
                          Collect Cash
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {unpaidFines.length === 0 && (
                  <tr><td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No unpaid fines available.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {selectedCashFine && (
            <form onSubmit={handleRecordCash} style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid var(--border-light)' }}>
              <h4 style={{ fontWeight: 700, marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Calculator size={18} color="var(--success)" />
                Confirm Cash Payment — Fine #{selectedCashFine.id} ({selectedCashFine.memberName})
              </h4>

              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', alignSelf: 'center' }}>Quick Cash Tendered:</span>
                {[Number(selectedCashFine.amount), 100, 500, 1000]
                  .filter((v, idx, arr) => v >= Number(selectedCashFine.amount) && arr.indexOf(v) === idx)
                  .map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className="btn-secondary"
                      onClick={() => setCashTendered(amt.toFixed(2))}
                      style={{ padding: '0.3rem 0.7rem', fontSize: '0.78rem' }}
                    >
                      LKR {amt.toFixed(2)}
                    </button>
                  ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 2fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ fontSize: '0.825rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Cash Tendered (LKR) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    data-testid="cash-amount-input"
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.825rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Change to Return</label>
                  <div style={{ padding: '0.75rem', background: '#ffffff', border: '1px solid var(--border-light)', borderRadius: '0.5rem', fontWeight: 700, color: 'var(--primary)' }}>
                    LKR {changeDue.toFixed(2)}
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: '0.825rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Optional Notes</label>
                  <input
                    type="text"
                    value={cashNotes}
                    onChange={(e) => setCashNotes(e.target.value)}
                    placeholder="e.g. Received in cash at circulation desk"
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button type="submit" disabled={submittingCash} className="btn-primary" data-testid="confirm-cash-btn">
                  {submittingCash ? 'Recording...' : `Confirm Cash Payment (LKR ${Number(selectedCashFine.amount).toFixed(2)})`}
                </button>
                <button type="button" className="btn-secondary" onClick={() => setSelectedCashFine(null)}>Cancel</button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB: All Payments */}
      {activeTab === 'ALL' && (
        <div className="premium-card">
          <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search size={16} style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadAll()}
                placeholder="Search reference, receipt, member..."
                style={{ paddingLeft: '2.3rem' }}
              />
            </div>
            <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} style={{ width: 'auto' }}>
              <option value="ALL">All Methods</option>
              <option value="PAYHERE">PayHere</option>
              <option value="CASH">Cash</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ width: 'auto' }}>
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">Success</option>
              <option value="PENDING_VERIFICATION">Pending Verification</option>
              <option value="PENDING">Pending</option>
              <option value="REJECTED">Rejected</option>
              <option value="FAILED">Failed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <button type="button" className="btn-primary" onClick={loadAll}>Search</button>
          </div>

          {loading ? (
            <p style={{ padding: '1rem', textAlign: 'center' }}>Loading payments...</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reference / Receipt</th>
                    <th>Member</th>
                    <th>Fines</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Verified By</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.paymentId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{p.paymentReference}</div>
                        {p.receiptNumber && <div style={{ fontSize: '0.75rem', color: 'var(--success)' }}>{p.receiptNumber}</div>}
                        {p.bankReference && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Bank Ref: {p.bankReference}</div>}
                      </td>
                      <td>{p.memberName} ({p.memberUsername})</td>
                      <td style={{ fontSize: '0.825rem' }}>{(p.fineDescriptions || []).join(', ')}</td>
                      <td>{p.paymentMethod}</td>
                      <td style={{ fontWeight: 600 }}>{p.currency} {Number(p.amount).toFixed(2)}</td>
                      <td><span className={`badge ${getBadgeClass(p.paymentStatus)}`}>{p.paymentStatus}</span></td>
                      <td style={{ fontSize: '0.825rem' }}>{p.verifiedByStaffName || '-'}</td>
                      <td style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        {p.receiptAvailable && (
                          <button type="button" className="btn-success" onClick={() => setReceiptPaymentId(p.paymentId)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <Receipt size={13} /> Receipt
                          </button>
                        )}
                        {p.hasReceiptSlip && (
                          <button type="button" className="btn-secondary" onClick={() => openInlineSlipModal(p)} style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <Eye size={13} /> Slip
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {payments.length === 0 && (
                    <tr><td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>No payments found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Inline Bank Slip Inspection Modal */}
      {slipModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.68)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div className="premium-card" style={{ width: '100%', maxWidth: '640px', maxHeight: '90vh', overflowY: 'auto', position: 'relative' }}>
            <button type="button" onClick={closeSlipModal} style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
              <X size={22} />
            </button>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.35rem' }}>Bank Slip Inspection</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              {slipModal.payment.memberName} ({slipModal.payment.memberUsername}) · {slipModal.payment.bankName} · Ref: <strong>{slipModal.payment.bankReference}</strong> · <strong>LKR {Number(slipModal.payment.amount).toFixed(2)}</strong>
            </p>
            <div style={{ background: '#f8fafc', border: '1px solid var(--border-light)', borderRadius: '0.5rem', padding: '0.75rem', marginBottom: '1rem', textAlign: 'center' }}>
              {slipModal.isPdf ? (
                <iframe src={slipModal.url} title="Bank Slip PDF" style={{ width: '100%', height: '380px', border: 'none' }} />
              ) : (
                <img src={slipModal.url} alt="Uploaded bank slip" style={{ maxWidth: '100%', maxHeight: '380px', borderRadius: '0.4rem' }} />
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button type="button" className="btn-secondary" onClick={closeSlipModal}>Close</button>
              {slipModal.payment.paymentStatus === 'PENDING_VERIFICATION' && (
                <>
                  <button type="button" className="btn-danger" style={{ padding: '0.6rem 1rem', fontSize: '0.875rem' }} onClick={() => { setRejectTarget(slipModal.payment); setRejectionReason(''); }}>
                    Reject
                  </button>
                  <button type="button" className="btn-success" style={{ padding: '0.6rem 1rem', fontSize: '0.875rem' }} onClick={() => handleApproveBankTransfer(slipModal.payment.paymentId)}>
                    Approve Transfer
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <form onSubmit={handleRejectBankTransfer} className="premium-card" style={{ width: '100%', maxWidth: '460px' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.5rem' }}>Reject Bank Transfer</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Ref: {rejectTarget.bankReference} ({rejectTarget.memberUsername})
            </p>
            <label style={{ fontSize: '0.825rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Rejection Reason *</label>
            <textarea
              required
              rows="3"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Explain why this transfer could not be verified..."
              style={{ marginBottom: '1rem' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button type="button" className="btn-secondary" onClick={() => setRejectTarget(null)}>Cancel</button>
              <button type="submit" className="btn-danger" style={{ padding: '0.6rem 1.1rem', fontSize: '0.875rem' }}>Confirm Reject</button>
            </div>
          </form>
        </div>
      )}

      {receiptPaymentId && (
        <PaymentReceiptModal paymentId={receiptPaymentId} onClose={() => setReceiptPaymentId(null)} />
      )}
    </div>
  );
};

export default PaymentManagement;
