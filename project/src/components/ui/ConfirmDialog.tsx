import Modal from './Modal';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message?: string;
  confirmLabel?: string;
  loading?: boolean;
}

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmLabel = 'Confirm',
  loading,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button onClick={onClose} className="btn btn-secondary btn-sm">Cancel</button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="btn btn-danger btn-sm"
          >
            {loading ? <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : confirmLabel}
          </button>
        </>
      }
    >
      <div className="flex gap-3">
        <div className="w-9 h-9 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
          <AlertTriangle className="w-4.5 h-4.5 text-red-600 w-[18px] h-[18px]" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-surface-900 mb-1">{title}</h3>
          <p className="text-sm text-surface-500">{message}</p>
        </div>
      </div>
    </Modal>
  );
}
