import React, { useEffect, useState } from 'react';
import { X, Printer, CheckCircle, Library } from 'lucide-react';
import api from '../../services/api';

const PaymentReceiptModal = ({ paymentId, onClose }) => {
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!paymentId) return;
    let mounted = true;
    const fetchReceipt = async () => {
      try {
        setLoading(true);
        setError('');
        const res = await api.get(`/payments/${paymentId}/receipt`);
        if (mounted) setReceipt(res.data);
      } catch (err) {
        if (mounted) {
          setError(err?.response?.data?.message || 'Unable to load payment receipt.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchReceipt();
    return () => {
      mounted = false;
    };
  }, [paymentId]);

  if (!paymentId) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '1rem',
      }}
    >
      <div
        className="premium-card"
        style={{
          width: '100%',
          maxWidth: '580px',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '2rem',
          position: 'relative',
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close receipt"
          style={{
            position: 'absolute',
            top: '1rem',
            right: '1rem',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--text-muted)',
          }}
        >
          <X size={22} />
        </button>

        {loading && <p style={{ textAlign: 'center', padding: '2rem' }}>Loading receipt...</p>}
        {error && (
          <div style={{ color: 'var(--danger)', padding: '1rem', background: 'rgba(239,68,68,0.08)', borderRadius: '0.5rem' }}>
            {error}
          </div>
        )}

        {receipt && !loading && (
          <div id="printable-receipt">
            <div style={{ textAlign: 'center', borderBottom: '2px solid var(--border-light)', paddingBottom: '1.25rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '50px', height: '50px', borderRadius: '0.75rem', background: 'var(--primary)', color: 'white', marginBottom: '0.6rem' }}>
                <Library size={26} />
              </div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>{receipt.libraryName}</h2>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>Official Fine Payment Receipt</p>
              <span className="badge badge-success" style={{ marginTop: '0.6rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <CheckCircle size={14} /> {receipt.paymentStatus}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Receipt Number</div>
                <div style={{ fontWeight: 700 }}>{receipt.receiptNumber}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Payment Reference</div>
                <div style={{ fontWeight: 600 }}>{receipt.paymentReference}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Member Name</div>
                <div style={{ fontWeight: 600 }}>{receipt.memberName} ({receipt.memberUsername})</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Payment Date</div>
                <div style={{ fontWeight: 600 }}>
                  {receipt.paymentDate ? new Date(receipt.paymentDate).toLocaleString() : '-'}
                </div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Payment Method</div>
                <div style={{ fontWeight: 600 }}>{receipt.paymentMethod}</div>
              </div>
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Amount Paid</div>
                <div style={{ fontWeight: 700, color: 'var(--success)', fontSize: '1.05rem' }}>
                  {receipt.currency} {Number(receipt.amount).toFixed(2)}
                </div>
              </div>
              {receipt.verifiedByStaffName && (
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Verified / Received By</div>
                  <div style={{ fontWeight: 600 }}>{receipt.verifiedByStaffName}</div>
                </div>
              )}
              {receipt.gatewayPaymentId && (
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>PayHere Payment ID</div>
                  <div style={{ fontWeight: 600 }}>{receipt.gatewayPaymentId}</div>
                </div>
              )}
              {receipt.bankReference && (
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Bank Reference</div>
                  <div style={{ fontWeight: 600 }}>{receipt.bankReference}</div>
                </div>
              )}
            </div>

            <div style={{ background: '#f8fafc', border: '1px solid var(--border-light)', borderRadius: '0.5rem', padding: '0.85rem', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.45rem' }}>
                Settled Fine Reference(s)
              </div>
              <ul style={{ paddingLeft: '1.2rem', fontSize: '0.875rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                {(receipt.fineReferences || []).map((ref, idx) => (
                  <li key={idx}>{ref}</li>
                ))}
              </ul>
            </div>

            {receipt.notes && (
              <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                <strong>Notes:</strong> {receipt.notes}
              </p>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button type="button" className="btn-secondary" onClick={onClose}>
                Close
              </button>
              <button type="button" className="btn-primary" onClick={() => window.print()} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <Printer size={16} /> Print / Save PDF
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PaymentReceiptModal;
