// FlameFlick — accessible modal. Closes on Escape, backdrop click or the fist (CANCEL) gesture;
// gesture navigation is scoped to the open dialog.
import { ReactNode, useEffect, useRef } from 'react';
import { useGestureCancel } from '../hooks/useGestureNav';

interface ModalProps {
    title: string;
    onClose: () => void;
    children: ReactNode;
    wide?: boolean;
    dismissible?: boolean;
}

export default function Modal({ title, onClose, children, wide, dismissible = true }: ModalProps) {
    const ref = useRef<HTMLDivElement>(null);
    useGestureCancel(onClose, dismissible);

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        ref.current?.focus();
        return () => previous?.focus?.();
    }, []);

    return (
        <div className="overlay" onMouseDown={(e) => dismissible && e.target === e.currentTarget && onClose()}>
            <div ref={ref} className={`modal${wide ? ' modal--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
                {children}
            </div>
        </div>
    );
}
