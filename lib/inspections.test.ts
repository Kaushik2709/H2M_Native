import { describe, expect, it } from 'vitest';
import { dayLabel, hoursToText, openInspectionOf, slotLabel, textToHours, timeLabel, type Inspection } from './inspections';

const booking = (over: Partial<Inspection>): Inspection => ({
  id: 'i1', status: 'requested', date: '2026-12-10', time: '11:00', startsAt: '', price: 1499, vehicleType: 'car',
  paymentMode: 'pay_inspector', paymentStatus: 'unpaid', reportUrl: null, provider: null,
  vehicle: { id: 'v1', title: 'Swift', city: 'Kolkata' }, dealer: null, cancelledBy: null, cancelReason: null, createdAt: '', ...over,
});

describe('inspections', () => {
  it('labels days and times for India', () => {
    expect(dayLabel('2026-12-10')).toBe('Thu, 10 Dec');
    expect(timeLabel('11:00')).toBe('11 am');
    expect(timeLabel('13:30')).toBe('1:30 pm');
    expect(timeLabel('12:00')).toBe('12 pm');
    expect(slotLabel({ date: '2026-12-10', time: '15:00' })).toBe('Thu, 10 Dec, 3 pm');
  });

  it('finds the open inspection of a car', () => {
    expect(openInspectionOf([booking({ status: 'cancelled' }), booking({ id: 'i2', status: 'confirmed' })], 'v1')?.id).toBe('i2');
    expect(openInspectionOf([booking({ status: 'completed' })], 'v1')).toBeNull();
    expect(openInspectionOf(undefined, 'v1')).toBeNull();
  });

  it('turns working hours into a line and back', () => {
    const hours = { weekdays: '10:00-18:00', sunday: 'closed' };
    expect(hoursToText(hours)).toBe('weekdays: 10:00-18:00; sunday: closed');
    expect(textToHours('weekdays: 10:00-18:00; Sunday: closed')).toEqual(hours);
    expect(textToHours('')).toEqual({});
    expect(textToHours('10 to 6')).toBeNull();
  });
});
