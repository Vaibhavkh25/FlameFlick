// FlameFlick — order confirmation with a scannable pickup QR (content: "<orderId>|<pickupCode>")
import { QRCodeSVG } from 'qrcode.react';
import Modal from './Modal';
import { formatMoney } from '../lib/config';

interface PickupModalProps {
    orderId: string;
    pickupCode: string;
    total: number;
    simulated: boolean;
    onClose: () => void;
}

export default function PickupModal({ orderId, pickupCode, total, simulated, onClose }: PickupModalProps) {
    return (
        <Modal title="Order placed" onClose={onClose}>
            <div style={{ textAlign: 'center' }}>
                <h2 style={{ fontSize: '1.6rem' }}>Order placed</h2>
                <p className="hint" style={{ marginTop: 4 }}>
                    Show this code at the counter when your order is ready.
                </p>
                <div className="qr-box" aria-label={`QR code for order ${orderId}`}>
                    <QRCodeSVG value={`${orderId}|${pickupCode}`} size={168} level="M" />
                </div>
                <div className="hint">Pickup code</div>
                <div className="pickup-code" data-testid="pickup-code">
                    {pickupCode}
                </div>
                <p className="hint" style={{ margin: '10px 0 18px' }}>
                    Order {orderId.slice(0, 13)}, paid {formatMoney(total)}
                    {simulated ? ' in demo credits (simulated)' : ''}
                </p>
                <button type="button" className="btn btn--primary btn--block" data-gesture-confirm onClick={onClose}>
                    Track my order
                </button>
            </div>
        </Modal>
    );
}
