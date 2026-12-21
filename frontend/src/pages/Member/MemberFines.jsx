import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  CreditCard,
  Banknote,
  Building2,
  Receipt,
  AlertCircle,
  CheckCircle,
  Clock,
  Upload,
  RefreshCw,
  Copy,
  Check,
  FileImage,
  Eye,
  Printer,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import api from '../../services/api';
import authService from '../../services/auth.service';
import PaymentReceiptModal from '../../components/Payments/PaymentReceiptModal';

const MemberFines = () => {
  const location = useLocation();
  const currentUser = authService.getCurrentUser();

  const [overview, setOverview] = useState({
    fines: [],
    outstandingFinesCount: 0,
    paidFinesCount: 0,
    pendingPaymentsCount: 0,
    totalOutstandingAmount: 0,
    payHereConfigured: false,
    payHereSandbox: true,
    bankAccountInfo: {},
  });
  const [payments, setPayments] = useState([]);
  const [selectedFineIds, setSelectedFineIds] = useState([]);
  const [activeMethod, setActiveMethod] = useState('PAYHERE');
  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [expandedPaymentId, setExpandedPaymentId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState(null);
  const [copiedField, setCopiedField] = useState('');
  const [receiptPaymentId, setReceiptPaymentId] = useState(null);
  const [slipPreviewUrl, setSlipPreviewUrl] = useState(null);
  const [dragOver, setDragOver] = useState(false);

  const [bankForm, setBankForm] = useState({
    bankName: '',
    bankReference: '',
    transactionDate: new Date().toISOString().split('T')[0],
    notes: '',
    receiptFile: null,
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const paymentState = params.get('payment');
    if (paymentState === 'return') {
      setBanner({
        type: 'info',
        text: 'Returned from PayHere Checkout. Final confirmation occurs automatically once PayHere sends a verified server notification. Click Refresh to check status.',
      });
    } else if (paymentState === 'cancel') {
      setBanner({
        type: 'warning',
        text: 'PayHere checkout was cancelled. Your fine remains unpaid.',
      });
    }
    loadData();
  }, [location.search]);

  useEffect(() => {
    if (!bankForm.receiptFile) {
      setSlipPreviewUrl(null);
      return;
    }
    if (bankForm.receiptFile.type.startsWith('image/')) {
      const url = URL.createObjectURL(bankForm.receiptFile);
      setSlipPreviewUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setSlipPreviewUrl(null);
  }, [bankForm.receiptFile]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [overviewRes, paymentsRes] = await Promise.all([
        api.get('/member/fines'),
        api.get('/member/payments'),
      ]);
      setOverview(overviewRes.data);
      setPayments(paymentsRes.data || []);
      const unpaidIds = (overviewRes.data?.fines || [])
        .filter((f) => f.status === 'UNPAID')
        .map((f) => f.id);
      setSelectedFineIds((prev) => {
        const kept = prev.filter((id) => unpaidIds.includes(id));
        return kept.length > 0 ? kept : unpaidIds.slice(0, 1);
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to load fines and payment history.',
      });
    } finally {
      setLoading(false);
    }
  };

  const unpaidFines = useMemo(
    () => (overview.fines || []).filter((f) => f.status === 'UNPAID'),
    [overview.fines]
  );

  const selectedFines = useMemo(
    () => unpaidFines.filter((f) => selectedFineIds.includes(f.id)),
    [unpaidFines, selectedFineIds]
  );

  const selectedTotal = useMemo(
    () => selectedFines.reduce((sum, f) => sum + Number(f.amount || 0), 0),
    [selectedFines]
  );

  const filteredPayments = useMemo(() => {
    if (historyFilter === 'ALL') return payments;
    if (historyFilter === 'PENDING') {
      return payments.filter(
        (p) => p.paymentStatus === 'PENDING' || p.paymentStatus === 'PENDING_VERIFICATION'
      );
    }
    return payments.filter((p) => p.paymentStatus === historyFilter);
  }, [payments, historyFilter]);

  const toggleFineSelection = (fineId) => {
    setSelectedFineIds((prev) =>
      prev.includes(fineId) ? prev.filter((id) => id !== fineId) : [...prev, fineId]
    );
  };

  const selectAllUnpaid = () => {
    if (selectedFineIds.length === unpaidFines.length) {
      setSelectedFineIds([]);
    } else {
      setSelectedFineIds(unpaidFines.map((f) => f.id));
    }
  };

  const copyText = async (label, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(''), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handlePayWithPayHere = async () => {
    if (selectedFineIds.length === 0) {
      setBanner({ type: 'error', text: 'Please select at least one unpaid fine first.' });
      return;
    }
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await api.post('/payments/payhere/initiate', { fineIds: selectedFineIds });
      const data = res.data;

      const form = document.createElement('form');
      form.method = 'POST';
      form.action = data.checkoutUrl;

      const fields = {
        merchant_id: data.merchantId,
        return_url: data.returnUrl,
        cancel_url: data.cancelUrl,
        notify_url: data.notifyUrl,
        order_id: data.orderId,
        items: data.items,
        currency: data.currency,
        amount: data.amount,
        first_name: data.firstName,
        last_name: data.lastName,
        email: data.email,
        phone: data.phone,
        address: data.address,
        city: data.city,
        country: data.country,
        hash: data.hash,
      };

      Object.entries(fields).forEach(([key, value]) => {
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = value ?? '';
        form.appendChild(input);
      });

      document.body.appendChild(form);
      form.submit();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Unable to initiate PayHere payment.',
      });
      setSubmitting(false);
    }
  };

  const handleBankTransferSubmit = async (e) => {
    e.preventDefault();
    if (selectedFineIds.length === 0) {
      setBanner({ type: 'error', text: 'Please select at least one unpaid fine to settle.' });
      return;
    }
    if (!bankForm.receiptFile) {
      setBanner({ type: 'error', text: 'Please attach your bank transfer slip (JPG, PNG, or PDF).' });
      return;
    }

    setSubmitting(true);
    setBanner(null);
    try {
      const fd = new FormData();
      selectedFineIds.forEach((id) => fd.append('fineIds', id));
      fd.append('amount', selectedTotal.toFixed(2));
      fd.append('bankName', bankForm.bankName);
      fd.append('bankReference', bankForm.bankReference);
      fd.append('transactionDate', bankForm.transactionDate);
      if (bankForm.notes) fd.append('notes', bankForm.notes);
      fd.append('receipt', bankForm.receiptFile);

      await api.post('/payments/bank-transfer/submit', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setBanner({
        type: 'success',
        text: 'Bank transfer submitted for staff verification (PENDING_VERIFICATION). Your fine stays UNPAID until staff verifies receipt of funds.',
      });
      setBankForm({
        bankName: '',
        bankReference: '',
        transactionDate: new Date().toISOString().split('T')[0],
        notes: '',
        receiptFile: null,
      });
      setSelectedFineIds([]);
      await loadData();
    } catch (err) {
      setBanner({
        type: 'error',
        text: err?.response?.data?.message || 'Failed to submit bank transfer.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewOwnSlip = async (paymentId) => {
    try {
      const res = await api.get(`/payments/${paymentId}/slip`, { responseType: 'blob' });
      const blobUrl = window.URL.createObjectURL(res.data);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } catch {
      setBanner({ type: 'error', text: 'Unable to open uploaded bank slip.' });
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'SUCCESS':
      case 'PAID':
        return 'badge-success';
      case 'PENDING':
      case 'PENDING_VERIFICATION':
        return 'badge-info';
      case 'FAILED':
      case 'REJECTED':
      case 'UNPAID':
        return 'badge-danger';
      default:
        return 'badge-secondary';
    }
  };

  const renderStatusStepper = (status) => {
    const steps =
      status === 'REJECTED' || status === 'FAILED' || status === 'CANCELLED'
        ? ['Initiated', 'Review / Gateway', status]
        : ['Initiated', 'Verification', 'Confirmed & Receipt'];

    const activeIdx =
      status === 'SUCCESS'
        ? 2
        : status === 'PENDING' || status === 'PENDING_VERIFICATION'
        ? 1
        : 2;

    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.6rem' }}>
        {steps.map((label, idx) => {
          const isFailed = idx === 2 && (status === 'REJECTED' || status === 'FAILED' || status === 'CANCELLED');
          const done = idx <= activeIdx;
          const color = isFailed ? 'var(--danger)' : done ? 'var(--success)' : '#94a3b8';
          return (
            <React.Fragment key={label}>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  padding: '0.2rem 0.6rem',
                  borderRadius: '999px',
                  background: isFailed ? 'rgba(239,68,68,0.12)' : done ? 'rgba(16,185,129,0.12)' : '#e2e8f0',
                  color,
                }}
              >
                {idx + 1}. {label}
              </span>
              {idx < steps.length - 1 && <span style={{ color: '#cbd5e1' }}>→</span>}
            </React.Fragment>
          );
        })}
      </div>
    );
  };

  if (loading) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading your fines...</div>;
  }

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>My Fines & Payments</h1>
          <p style={{ color: 'var(--text-muted)' }}>
            Select one or more unpaid fines below to pay via PayHere, Cash at Library, or Bank Transfer
          </p>
        </div>
        <button type="button" onClick={loadData} className="btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <RefreshCw size={16} /> Refresh Status
        </button>
      </div>

      {banner && (
        <div
          style={{
            padding: '0.9rem 1rem',
            borderRadius: '0.5rem',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            background:
              banner.type === 'error'
                ? 'rgba(239,68,68,0.1)'
                : banner.type === 'success'
                ? 'rgba(16,185,129,0.12)'
                : 'rgba(99,102,241,0.1)',
            color:
              banner.type === 'error'
                ? 'var(--danger)'
                : banner.type === 'success'
                ? 'var(--success)'
                : 'var(--primary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            {banner.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
            <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="stat-grid">
        <div className="premium-card" style={{ borderLeft: '4px solid var(--danger)' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Total Outstanding</p>
          <h3 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--danger)', marginTop: '0.35rem' }}>
            LKR {Number(overview.totalOutstandingAmount || 0).toFixed(2)}
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{overview.outstandingFinesCount} unpaid fine(s)</p>
        </div>

        <div className="premium-card" style={{ borderLeft: '4px solid var(--success)' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Paid Fines</p>
          <h3 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--success)', marginTop: '0.35rem' }}>
            {overview.paidFinesCount}
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Settled & receipted</p>
        </div>

        <div className="premium-card" style={{ borderLeft: '4px solid var(--primary)' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Pending Payments</p>
          <h3 style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--primary)', marginTop: '0.35rem' }}>
            {overview.pendingPaymentsCount}
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Awaiting verification / gateway</p>
        </div>

        <div className="premium-card" style={{ borderLeft: '4px solid #0284c7' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>Selected to Pay Now</p>
          <h3 style={{ fontSize: '1.75rem', fontWeight: 700, color: '#0284c7', marginTop: '0.35rem' }}>
            LKR {selectedTotal.toFixed(2)}
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{selectedFineIds.length} fine(s) selected</p>
        </div>
      </div>

      {/* Step 1: Select Fines (Clickable Rows!) */}
      <div className="premium-card" style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>Step 1 — Select Unpaid Fines</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Click any unpaid row to toggle selection (supports paying multiple fines together)</p>
          </div>
          {unpaidFines.length > 0 && (
            <button type="button" className="btn-secondary" onClick={selectAllUnpaid} style={{ padding: '0.45rem 0.9rem', fontSize: '0.825rem' }}>
              {selectedFineIds.length === unpaidFines.length ? 'Deselect All' : `Select All Unpaid (${unpaidFines.length})`}
            </button>
          )}
        </div>

        {(overview.fines || []).length === 0 ? (
          <p style={{ color: 'var(--text-muted)', padding: '1rem 0' }}>You have no library fines.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '48px' }}>Select</th>
                  <th>Fine ID</th>
                  <th>Book Title</th>
                  <th>Return Date</th>
                  <th>Amount (LKR)</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {overview.fines.map((fine) => {
                  const isUnpaid = fine.status === 'UNPAID';
                  const isSelected = selectedFineIds.includes(fine.id);
                  return (
                    <tr
                      key={fine.id}
                      onClick={() => isUnpaid && toggleFineSelection(fine.id)}
                      style={{
                        cursor: isUnpaid ? 'pointer' : 'default',
                        background: isSelected ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                        transition: 'background 0.15s ease',
                      }}
                    >
                      <td onClick={(e) => e.stopPropagation()}>
                        {isUnpaid && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleFineSelection(fine.id)}
                            style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                            data-testid={`select-fine-${fine.id}`}
                          />
                        )}
                      </td>
                      <td style={{ fontWeight: 600 }}>#{fine.id}</td>
                      <td>{fine.bookTitle || '-'}</td>
                      <td>{fine.returnDate || '-'}</td>
                      <td style={{ fontWeight: 700, color: isUnpaid ? 'var(--danger)' : 'var(--text-main)' }}>
                        LKR {Number(fine.amount || 0).toFixed(2)}
                      </td>
                      <td>
                        <span className={`badge ${getStatusBadge(fine.status)}`}>{fine.status}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Step 2: Interactive Payment Methods */}
      <div className="premium-card" style={{ marginBottom: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700 }}>Step 2 — Choose Payment Method</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {selectedFines.length > 0
                ? `Settling ${selectedFines.map((f) => `#${f.id}`).join(', ')} — Total LKR ${selectedTotal.toFixed(2)}`
                : 'Select one or more unpaid fines above to proceed'}
            </p>
          </div>
          <span className="badge badge-info" style={{ fontSize: '0.9rem', padding: '0.4rem 0.9rem' }}>
            Total: LKR {selectedTotal.toFixed(2)}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          <button
            type="button"
            onClick={() => setActiveMethod('PAYHERE')}
            data-testid="method-payhere"
            className="premium-card"
            style={{
              textAlign: 'left',
              cursor: 'pointer',
              borderWidth: activeMethod === 'PAYHERE' ? '2px' : '1px',
              borderColor: activeMethod === 'PAYHERE' ? 'var(--primary)' : 'var(--border-light)',
              background: activeMethod === 'PAYHERE' ? 'rgba(99,102,241,0.07)' : '#ffffff',
            }}
          >
            <CreditCard size={26} color="var(--primary)" style={{ marginBottom: '0.5rem' }} />
            <h4 style={{ fontWeight: 700, marginBottom: '0.25rem' }}>1. Pay Online with PayHere</h4>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Card & Sri Lankan bank checkout via PayHere {overview.payHereSandbox ? '(Sandbox)' : '(Live)'}.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveMethod('CASH')}
            data-testid="method-cash"
            className="premium-card"
            style={{
              textAlign: 'left',
              cursor: 'pointer',
              borderWidth: activeMethod === 'CASH' ? '2px' : '1px',
              borderColor: activeMethod === 'CASH' ? 'var(--success)' : 'var(--border-light)',
              background: activeMethod === 'CASH' ? 'rgba(16,185,129,0.07)' : '#ffffff',
            }}
          >
            <Banknote size={26} color="var(--success)" style={{ marginBottom: '0.5rem' }} />
            <h4 style={{ fontWeight: 700, marginBottom: '0.25rem' }}>2. Pay at Library (Cash)</h4>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Generate a desk payment slip & pay cash to library staff for an instant receipt.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveMethod('BANK_TRANSFER')}
            data-testid="method-bank-transfer"
            className="premium-card"
            style={{
              textAlign: 'left',
              cursor: 'pointer',
              borderWidth: activeMethod === 'BANK_TRANSFER' ? '2px' : '1px',
              borderColor: activeMethod === 'BANK_TRANSFER' ? '#0284c7' : 'var(--border-light)',
              background: activeMethod === 'BANK_TRANSFER' ? 'rgba(2,132,199,0.07)' : '#ffffff',
            }}
          >
            <Building2 size={26} color="#0284c7" style={{ marginBottom: '0.5rem' }} />
            <h4 style={{ fontWeight: 700, marginBottom: '0.25rem' }}>3. Bank Transfer</h4>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Copy library bank details, transfer funds, and drag-and-drop your bank slip.
            </p>
          </button>
        </div>

        {/* PAYHERE PANEL */}
        {activeMethod === 'PAYHERE' && (
          <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h4 style={{ fontWeight: 700 }}>PayHere Online Checkout Summary</h4>
              <span className={`badge ${overview.payHereConfigured ? 'badge-success' : 'badge-secondary'}`}>
                {overview.payHereConfigured
                  ? overview.payHereSandbox ? 'PayHere Sandbox Ready' : 'PayHere Live Ready'
                  : 'Sandbox Credentials Not Set'}
              </span>
            </div>

            {selectedFines.length > 0 && (
              <div style={{ background: '#ffffff', border: '1px solid var(--border-light)', borderRadius: '0.5rem', padding: '0.85rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
                {selectedFines.map((f) => (
                  <div key={f.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0' }}>
                    <span>Fine #{f.id} — {f.bookTitle}</span>
                    <strong>LKR {Number(f.amount).toFixed(2)}</strong>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-light)', marginTop: '0.5rem', paddingTop: '0.5rem', fontWeight: 700, color: 'var(--primary)' }}>
                  <span>Total Payable (LKR)</span>
                  <span>LKR {selectedTotal.toFixed(2)}</span>
                </div>
              </div>
            )}

            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              The payment hash is generated securely on the server. Your fine is marked <strong>PAID</strong> only after PayHere sends a verified server notification (`status_code = 2`).
            </p>

            {!overview.payHereConfigured && (
              <div style={{ fontSize: '0.82rem', color: '#b45309', background: '#fef3c7', padding: '0.7rem 0.9rem', borderRadius: '0.5rem', marginBottom: '1rem' }}>
                To enable live PayHere Sandbox redirects, set <code>PAYHERE_MERCHANT_ID</code> and <code>PAYHERE_MERCHANT_SECRET</code> on the backend and restart Spring Boot. You can test <strong>Cash</strong> and <strong>Bank Transfer</strong> immediately below!
              </div>
            )}

            <button
              type="button"
              onClick={handlePayWithPayHere}
              disabled={submitting || selectedFineIds.length === 0 || !overview.payHereConfigured}
              className="btn-primary"
              data-testid="pay-with-payhere-btn"
            >
              {submitting ? 'Redirecting to PayHere...' : `Pay with PayHere (LKR ${selectedTotal.toFixed(2)})`}
            </button>
          </div>
        )}

        {/* CASH PANEL */}
        {activeMethod === 'CASH' && (
          <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h4 style={{ fontWeight: 700 }}>Pay Cash at Library — Circulation Desk Slip</h4>
              <button type="button" className="btn-secondary" onClick={() => window.print()} style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Printer size={14} /> Print Desk Slip
              </button>
            </div>
            <div style={{ background: '#ffffff', border: '1px dashed var(--success)', borderRadius: '0.5rem', padding: '1rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
                <div><span style={{ color: 'var(--text-muted)' }}>Member:</span> <strong>{currentUser?.username}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Fine Reference(s):</span> <strong>{selectedFines.length > 0 ? selectedFines.map((f) => `#${f.id}`).join(', ') : 'None selected'}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Amount Due:</span> <strong style={{ color: 'var(--success)' }}>LKR {selectedTotal.toFixed(2)}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Desk Location:</span> <strong>Circulation & Help Desk</strong></div>
              </div>
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Present your username and fine ID(s) to authorized library staff. Once staff confirms your cash payment in <strong>Staff → Payments → Record Cash Payment</strong>, your fine automatically updates to <strong>PAID</strong> and an official receipt appears below.
            </p>
          </div>
        )}

        {/* BANK TRANSFER PANEL */}
        {activeMethod === 'BANK_TRANSFER' && (
          <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '0.75rem', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h4 style={{ fontWeight: 700 }}>Official Library Bank Account Details</h4>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => copyText('accountNumber', overview.bankAccountInfo?.accountNumber || '')}
                style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                {copiedField === 'accountNumber' ? <><Check size={14} color="var(--success)" /> Copied Account No!</> : <><Copy size={14} /> Copy Account No</>}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', background: '#ffffff', padding: '1rem', borderRadius: '0.5rem', border: '1px solid var(--border-light)', marginBottom: '1.25rem', fontSize: '0.875rem' }}>
              <div><span style={{ color: 'var(--text-muted)' }}>Bank:</span> <strong>{overview.bankAccountInfo?.bankName}</strong></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Branch:</span> <strong>{overview.bankAccountInfo?.branchName}</strong></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Account Name:</span> <strong>{overview.bankAccountInfo?.accountName}</strong></div>
              <div><span style={{ color: 'var(--text-muted)' }}>Account No:</span> <strong>{overview.bankAccountInfo?.accountNumber}</strong></div>
            </div>

            <form onSubmit={handleBankTransferSubmit} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.825rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Your Bank Name *</label>
                <input
                  type="text"
                  required
                  value={bankForm.bankName}
                  onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                  placeholder="e.g. Bank of Ceylon / Commercial Bank"
                  data-testid="bank-name-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.825rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Transaction / Reference Number *</label>
                <input
                  type="text"
                  required
                  value={bankForm.bankReference}
                  onChange={(e) => setBankForm({ ...bankForm, bankReference: e.target.value })}
                  placeholder="e.g. BOC-20261221-9042"
                  data-testid="bank-ref-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.825rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Transaction Date *</label>
                <input
                  type="date"
                  required
                  value={bankForm.transactionDate}
                  onChange={(e) => setBankForm({ ...bankForm, transactionDate: e.target.value })}
                  data-testid="bank-date-input"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.825rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Optional Notes</label>
                <input
                  type="text"
                  value={bankForm.notes}
                  onChange={(e) => setBankForm({ ...bankForm, notes: e.target.value })}
                  placeholder="e.g. Online CEFT transfer"
                />
              </div>

              {/* Interactive Drag-and-Drop Slip Upload + Live Preview */}
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '0.825rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                  Bank Slip / Receipt (JPG, PNG, PDF, max 5MB) *
                </label>
                <div
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) setBankForm({ ...bankForm, receiptFile: file });
                  }}
                  style={{
                    border: `2px dashed ${dragOver ? 'var(--primary)' : '#cbd5e1'}`,
                    background: dragOver ? 'rgba(99,102,241,0.06)' : '#ffffff',
                    borderRadius: '0.65rem',
                    padding: '1rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    {slipPreviewUrl ? (
                      <img src={slipPreviewUrl} alt="Slip preview" style={{ width: '52px', height: '52px', objectFit: 'cover', borderRadius: '0.4rem', border: '1px solid var(--border-light)' }} />
                    ) : (
                      <FileImage size={28} color="var(--primary)" />
                    )}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>
                        {bankForm.receiptFile ? bankForm.receiptFile.name : 'Drag & drop your bank slip here, or choose a file'}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {bankForm.receiptFile
                          ? `${(bankForm.receiptFile.size / 1024).toFixed(1)} KB`
                          : 'Accepted formats: JPG, PNG, PDF (up to 5 MB)'}
                      </div>
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf"
                    onChange={(e) => setBankForm({ ...bankForm, receiptFile: e.target.files?.[0] || null })}
                    data-testid="bank-slip-input"
                    style={{ width: 'auto', maxWidth: '240px', padding: '0.4rem' }}
                  />
                </div>
              </div>

              <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Clock size={14} /> Uploaded slips stay <strong>PENDING_VERIFICATION</strong> until verified by library staff.
                </span>
                <button
                  type="submit"
                  disabled={submitting || selectedFineIds.length === 0}
                  className="btn-primary"
                  data-testid="submit-bank-transfer-btn"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Upload size={16} />
                  {submitting ? 'Submitting...' : `Submit Bank Transfer (LKR ${selectedTotal.toFixed(2)})`}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Step 3: Interactive Payment History with Filters & Expandable Status Timeline */}
      <div className="premium-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Sparkles size={18} color="var(--primary)" /> Payment History ({filteredPayments.length})
          </h3>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {['ALL', 'SUCCESS', 'PENDING', 'REJECTED'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setHistoryFilter(tab)}
                className={historyFilter === tab ? 'btn-primary' : 'btn-secondary'}
                style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredPayments.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', padding: '0.75rem 0' }}>No payment records match this filter.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {filteredPayments.map((p) => {
              const isExpanded = expandedPaymentId === p.paymentId;
              return (
                <div
                  key={p.paymentId}
                  style={{
                    border: '1px solid var(--border-light)',
                    borderRadius: '0.65rem',
                    padding: '0.95rem 1.1rem',
                    background: isExpanded ? '#f8fafc' : '#ffffff',
                    transition: 'background 0.15s ease',
                  }}
                >
                  <div
                    onClick={() => setExpandedPaymentId(isExpanded ? null : p.paymentId)}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', cursor: 'pointer' }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.95rem' }}>{p.paymentReference}</strong>
                        <span className={`badge ${getStatusBadge(p.paymentStatus)}`}>{p.paymentStatus}</span>
                        <span className="badge badge-secondary" style={{ fontSize: '0.72rem' }}>{p.paymentMethod}</span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                        {(p.fineDescriptions || []).join(', ')} · {p.createdAt ? new Date(p.createdAt).toLocaleString() : '-'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }} onClick={(e) => e.stopPropagation()}>
                      <strong style={{ fontSize: '1rem', color: 'var(--text-main)' }}>
                        {p.currency} {Number(p.amount).toFixed(2)}
                      </strong>
                      {p.receiptAvailable && (
                        <button
                          type="button"
                          onClick={() => setReceiptPaymentId(p.paymentId)}
                          className="btn-success"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                        >
                          <Receipt size={14} /> Receipt
                        </button>
                      )}
                      {p.hasReceiptSlip && (
                        <button
                          type="button"
                          onClick={() => handleViewOwnSlip(p.paymentId)}
                          className="btn-secondary"
                          style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                        >
                          <Eye size={13} /> Slip
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedPaymentId(isExpanded ? null : p.paymentId)}
                        style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
                        aria-label="Toggle payment details"
                      >
                        {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div style={{ marginTop: '0.85rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border-light)', fontSize: '0.84rem' }}>
                      {renderStatusStepper(p.paymentStatus)}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem', marginTop: '0.85rem' }}>
                        {p.receiptNumber && <div><strong>Receipt #:</strong> {p.receiptNumber}</div>}
                        {p.bankName && <div><strong>Bank:</strong> {p.bankName}</div>}
                        {p.bankReference && <div><strong>Bank Ref:</strong> {p.bankReference}</div>}
                        {p.verifiedByStaffName && <div><strong>Verified By:</strong> {p.verifiedByStaffName}</div>}
                        {p.notes && <div><strong>Notes:</strong> {p.notes}</div>}
                        {p.rejectionReason && <div style={{ color: 'var(--danger)' }}><strong>Rejection Reason:</strong> {p.rejectionReason}</div>}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {receiptPaymentId && (
        <PaymentReceiptModal paymentId={receiptPaymentId} onClose={() => setReceiptPaymentId(null)} />
      )}
    </div>
  );
};

export default MemberFines;
