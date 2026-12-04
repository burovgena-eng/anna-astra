import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';

const bookingSchema = z.object({
  name: z.string().trim().min(1, 'имя обязательно').max(120),
  contact: z.string().trim().min(3).max(200),
  service: z.enum(['natal', 'tarot', 'runes', 'combo']),
  date: z.string().nullable().optional(),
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
