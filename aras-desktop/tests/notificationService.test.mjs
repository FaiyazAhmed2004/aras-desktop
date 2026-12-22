import assert from 'node:assert/strict';
import test from 'node:test';
import { createNotificationService } from '../src/services/notificationService.ts';

test('notification service triggers once per condition incident, deduplicates, and re-arms after recovery', async () => {
  const sent = [];
  let clockMs = Date.UTC(2026, 11, 8, 7, 15, 0);

  const service = createNotificationService({
    now: () => new Date(clockMs),
    sender: {
      async send(payload) {
        sent.push(payload);
        return { status: 'delivered' };
      },
    },
  });

  // Normal baseline triggers nothing.
  await Promise.all(
    service.evaluateConditions({
      oxygenLevel: 'normal',
      filterCondition: 'normal',
      source: 'simulation',
    }),
  );
  assert.equal(sent.length, 0);
  assert.equal(service.getHistory().length, 0);

  // Rising edge for low dissolved oxygen sends one clearly simulated notification.
  await Promise.all(
    service.evaluateConditions({
      oxygenLevel: 'low',
      filterCondition: 'normal',
      source: 'simulation',
    }),
  );
  assert.equal(sent.length, 1);
  assert.equal(sent[0].conditionId, 'low-dissolved-oxygen');
  assert.match(sent[0].title, /Simulated/i);
  const activeO2 = service.getActiveAlert('low-dissolved-oxygen');
  assert.ok(activeO2);
  assert.equal(activeO2.severity, 'critical');
  assert.equal(activeO2.deliveryStatus, 'delivered');
  assert.equal(activeO2.resolvedAt, null);

  // Repeated evaluation while unresolved must not send duplicate notifications.
  clockMs += 5000;
  await Promise.all(
    service.evaluateConditions({
      oxygenLevel: 'low',
      filterCondition: 'normal',
      source: 'simulation',
    }),
  );
  assert.equal(sent.length, 1);

  // Independent filter-cleaning condition triggers while low oxygen remains active.
  clockMs += 5000;
  await Promise.all(
    service.evaluateConditions({
      oxygenLevel: 'low',
      filterCondition: 'needs-cleaning',
      source: 'simulation',
    }),
  );
  assert.equal(sent.length, 2);
  assert.equal(sent[1].conditionId, 'filters-need-cleaning');
  assert.equal(service.getActiveAlert('filters-need-cleaning')?.severity, 'warning');

  // Resolving low oxygen records resolvedAt and allows future incidents to notify again.
  clockMs += 10000;
  await Promise.all(
    service.evaluateConditions({
      oxygenLevel: 'normal',
      filterCondition: 'needs-cleaning',
      source: 'simulation',
    }),
  );
  assert.equal(service.getActiveAlert('low-dissolved-oxygen'), undefined);
  assert.ok(service.getHistory().find(r => r.id === activeO2.id)?.resolvedAt);

  // A new sensor-sourced low-oxygen event notifies again without simulated label.
  clockMs += 10000;
  await Promise.all(
    service.evaluateConditions({
      oxygenLevel: 'low',
      filterCondition: 'needs-cleaning',
      source: 'sensor',
    }),
  );
  assert.equal(sent.length, 3);
  assert.doesNotMatch(sent[2].title, /Simulated/i);
});

test('notification service reports failed and unavailable delivery truthfully and supports acknowledgement', async () => {
  const failingService = createNotificationService({
    sender: {
      async send() {
        return { status: 'failed', error: 'Toast service disabled' };
      },
    },
  });

  await Promise.all(
    failingService.evaluateConditions({
      oxygenLevel: 'low',
      filterCondition: 'normal',
      source: 'simulation',
    }),
  );
  const failedAlert = failingService.getActiveAlert('low-dissolved-oxygen');
  assert.ok(failedAlert);
  assert.equal(failedAlert.deliveryStatus, 'failed');
  assert.equal(failedAlert.deliveryError, 'Toast service disabled');
  assert.equal(failedAlert.acknowledged, false);
  assert.equal(failingService.acknowledgeAlert(failedAlert.id), true);
  assert.equal(failingService.getActiveAlert('low-dissolved-oxygen')?.acknowledged, true);

  // Default sender outside Tauri/Node reports unavailable instead of claiming delivery.
  const nodeDefaultService = createNotificationService();
  await Promise.all(
    nodeDefaultService.evaluateConditions({
      oxygenLevel: 'normal',
      filterCondition: 'needs-cleaning',
      source: 'simulation',
    }),
  );
  assert.equal(
    nodeDefaultService.getActiveAlert('filters-need-cleaning')?.deliveryStatus,
    'unavailable',
  );
});
