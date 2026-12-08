import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const bookingSchema = z.object({
  name: z.string().trim().min(1, 'имя обязательно').max(120),
  contact: z.string().trim().min(3).max(200),
  service: z.enum(['natal', 'tarot', 'runes', 'combo']),
  date: z.string().refine(isCalendarDate).nullable().optional(),
  consent: z.literal(true),
  question: z.string().trim().max(2000).nullable().optional(),
});

export async function POST(req: Request) {
  try {
    const json = await req.json().catch(() => null);
    if (!json) {
      return NextResponse.json({ ok: false, error: 'Некорректный запрос' }, { status: 400 });
    }
    const parsed = bookingSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Проверьте поля формы', issues: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }
    const d = parsed.data;
    const booking = await db.booking.create({
      data: {
        name: d.name,
        contact: d.contact,
        service: d.service,
        date: d.date || null,
        question: d.question || null,
      },
    });
    return NextResponse.json({ ok: true, id: booking.id });
  } catch (e) {
    console.error('[booking] ошибка записи:', e);
    return NextResponse.json({ ok: false, error: 'Сервер не смог сохранить заявку' }, { status: 500 });
  }
}
