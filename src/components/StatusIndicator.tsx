import React from 'react';
import { CheckCircle2, Clock, CreditCard, XCircle } from 'lucide-react';
import { getStatusLabel, RequestStatus } from '../types';

export const StatusIndicator: React.FC<{ status: RequestStatus }> = ({ status }) => {
  switch (status) {
    case 'pendiente':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{getStatusLabel(status)}</span>
        </span>
      );
    case 'pago_pendiente':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 whitespace-nowrap">
          <CreditCard className="w-3.5 h-3.5 shrink-0" />
          <span>{getStatusLabel(status)}</span>
        </span>
      );
    case 'confirmado':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{getStatusLabel(status)}</span>
        </span>
      );
    case 'cancelado':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{getStatusLabel(status)}</span>
        </span>
      );
  }
};
