import { invoke, isTauri } from '@tauri-apps/api/core';
import type { OxygenLevel } from '../three/fishBehaviour.ts';
import type { FilterCondition } from '../three/waterPipes.ts';

export type DataSourceMode = 'simulation' | 'sensor';
export type AlertSeverity = 'warning' | 'critical';
export type AlertConditionId = 'low-dissolved-oxygen' | 'filters-need-cleaning';
export type DeliveryStatus = 'pending' | 'delivered' | 'unavailable' | 'failed';

export interface SystemConditionState {
  oxygenLevel: OxygenLevel;
  filterCondition: FilterCondition;
  source: DataSourceMode;
}

export interface SystemAlertRecord {
  id: string;
  conditionId: AlertConditionId;
  severity: AlertSeverity;
  title: string;
  body: string;
  source: DataSourceMode;
  triggeredAt: string;
  resolvedAt: string | null;
  acknowledged: boolean;
  deliveryStatus: DeliveryStatus;
  deliveryError?: string;
}

export interface NotificationDeliveryResult {
  status: Exclude<DeliveryStatus, 'pending'>;
  error?: string;
}

export interface NotificationSender {
  send: (payload: {
    title: string;
    body: string;
    severity: AlertSeverity;
    conditionId: AlertConditionId;
  }) => Promise<NotificationDeliveryResult>;
}

export interface NotificationServiceOptions {
  sender?: NotificationSender;
  now?: () => Date;
  onChange?: (records: readonly SystemAlertRecord[]) => void;
}

interface ConditionDescriptor {
  conditionId: AlertConditionId;
  severity: AlertSeverity;
  isActive: (state: SystemConditionState) => boolean;
  title: (source: DataSourceMode) => string;
  body: (source: DataSourceMode) => string;
}

const CONDITION_DESCRIPTORS: readonly ConditionDescriptor[] = [
  {
    conditionId: 'low-dissolved-oxygen',
    severity: 'critical',
    isActive: state => state.oxygenLevel === 'low',
    title: source =>
      source === 'simulation'
        ? 'ARAS Desktop (Simulated): Low dissolved oxygen'
        : 'ARAS Desktop: Low dissolved oxygen',
    body: source =>
      source === 'simulation'
        ? 'Simulated alert — Check aeration and fish behaviour near the water surface.'
        : 'Dissolved oxygen is low — Check aeration and fish behaviour near the water surface.',
  },
  {
    conditionId: 'filters-need-cleaning',
    severity: 'warning',
    isActive: state => state.filterCondition === 'needs-cleaning',
    title: source =>
      source === 'simulation'
        ? 'ARAS Desktop (Simulated): Filters need cleaning'
        : 'ARAS Desktop: Filters need cleaning',
    body: source =>
      source === 'simulation'
        ? 'Simulated alert — Filter maintenance due; water clarity across the system is affected.'
        : 'Filter maintenance due — Inspect and clean the filter array.',
  },
];

/**
 * Default native notification sender backed by the Tauri `send_system_notification`
 * command (`tauri-plugin-notification`). Returns `'unavailable'` outside Tauri
 * and `'failed'` if the OS notification call returns an error.
 */
export function createTauriNotificationSender(): NotificationSender {
  return {
    async send({ title, body }) {
      if (typeof window === 'undefined' || !isTauri()) {
        return { status: 'unavailable' };
      }
      try {
        await invoke('send_system_notification', { title, body });
        return { status: 'delivered' };
      } catch (cause) {
        return {
          status: 'failed',
          error: cause instanceof Error ? cause.message : String(cause),
        };
      }
    },
  };
}

/**
 * Condition-driven notification service.
 * Reacts strictly to normalized ARAS system conditions (not UI test buttons),
 * deduplicating unresolved alerts and reporting real OS delivery outcomes.
 */
export function createNotificationService(options: NotificationServiceOptions = {}) {
  const sender = options.sender ?? createTauriNotificationSender();
  const now = options.now ?? (() => new Date());

  const history: SystemAlertRecord[] = [];
  const activeByCondition = new Map<AlertConditionId, SystemAlertRecord>();
  let sequence = 0;

  function notifyListeners() {
    options.onChange?.(history.map(record => ({ ...record })));
  }

  function evaluateConditions(state: SystemConditionState): Promise<void>[] {
    const deliveries: Promise<void>[] = [];
    let mutated = false;

    for (const descriptor of CONDITION_DESCRIPTORS) {
      const activeNow = descriptor.isActive(state);
      const existing = activeByCondition.get(descriptor.conditionId);

      if (activeNow && !existing) {
        sequence++;
        const record: SystemAlertRecord = {
          id: `${descriptor.conditionId}-${sequence}`,
          conditionId: descriptor.conditionId,
          severity: descriptor.severity,
          title: descriptor.title(state.source),
          body: descriptor.body(state.source),
          source: state.source,
          triggeredAt: now().toISOString(),
          resolvedAt: null,
          acknowledged: false,
          deliveryStatus: 'pending',
        };
        activeByCondition.set(descriptor.conditionId, record);
        history.unshift(record);
        mutated = true;

        const delivery = sender
          .send({
            title: record.title,
            body: record.body,
            severity: record.severity,
            conditionId: record.conditionId,
          })
          .then(result => {
            record.deliveryStatus = result.status;
            record.deliveryError = result.error;
            notifyListeners();
          })
          .catch(cause => {
            record.deliveryStatus = 'failed';
            record.deliveryError = cause instanceof Error ? cause.message : String(cause);
            notifyListeners();
          });
        deliveries.push(delivery);
      } else if (!activeNow && existing) {
        existing.resolvedAt = now().toISOString();
        activeByCondition.delete(descriptor.conditionId);
        mutated = true;
      }
    }

    if (mutated) {
      notifyListeners();
    }

    return deliveries;
  }

  function acknowledgeAlert(alertId: string): boolean {
    const target = history.find(item => item.id === alertId);
    if (!target || target.acknowledged) return false;
    target.acknowledged = true;
    notifyListeners();
    return true;
  }

  function getActiveAlert(conditionId: AlertConditionId): SystemAlertRecord | undefined {
    const active = activeByCondition.get(conditionId);
    return active ? { ...active } : undefined;
  }

  function getHistory(): SystemAlertRecord[] {
    return history.map(record => ({ ...record }));
  }

  return {
    evaluateConditions,
    acknowledgeAlert,
    getActiveAlert,
    getHistory,
  };
}
