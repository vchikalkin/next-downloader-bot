import { AsyncLocalStorage } from 'node:async_hooks';
import { freeLimits, type PlanLimits, type PlanName, plusLimits } from '@/constants/limits';

const storage = new AsyncLocalStorage<PlanLimits>();

export function limitsFor(plan: PlanName): PlanLimits {
  return plan === 'plus' ? plusLimits : freeLimits;
}

export function currentLimits(): PlanLimits {
  return storage.getStore() ?? freeLimits;
}

export function runWithPlan<T>(plan: PlanName, fn: () => Promise<T>): Promise<T> {
  return storage.run(limitsFor(plan), fn);
}
