// Acquisition runs in Postgres (Neon).
//   GET              every run, without its readings
//   GET    ?id=...   one run with its readings
//   POST   run       saves a finished run, replacing one with the same id
//   DELETE ?id=...   deletes a run and its readings
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '../generated/prisma/client.js';
import { authed } from './_auth.js';
import { BadRun, parseRun, toClient } from './_run.js';

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }),
});

async function handle(request: Request, act: () => Promise<Response>) {
  if (!authed(request.headers.get('cookie'))) {
    return Response.json({ error: 'Login diperlukan' }, { status: 401 });
  }
  try {
    return await act();
  } catch (err) {
    if (err instanceof BadRun) return Response.json({ error: err.message }, { status: 400 });
    console.error(err);
    return Response.json({ error: 'Database gagal diakses' }, { status: 500 });
  }
}

const idOf = (request: Request) => new URL(request.url).searchParams.get('id');

export function GET(request: Request) {
  return handle(request, async () => {
    const id = idOf(request);
    if (!id) {
      const runs = await prisma.run.findMany({
        orderBy: { id: 'desc' },
        include: { _count: { select: { readings: true } } },
      });
      return Response.json(runs.map(toClient));
    }
    const run = await prisma.run.findUnique({
      where: { id },
      include: { readings: { orderBy: { at: 'asc' } } },
    });
    return run ? Response.json(toClient(run)) : Response.json({ error: 'Tidak ada' }, { status: 404 });
  });
}

export function POST(request: Request) {
  return handle(request, async () => {
    const { run, readings } = parseRun(await request.json().catch(() => null));
    await prisma.$transaction([
      prisma.reading.deleteMany({ where: { runId: run.id } }),
      prisma.run.upsert({ where: { id: run.id }, create: run, update: run }),
      prisma.reading.createMany({ data: readings }),
    ]);
    return Response.json({ ok: true });
  });
}

export function DELETE(request: Request) {
  return handle(request, async () => {
    const id = idOf(request);
    if (!id) throw new BadRun('id kosong');
    await prisma.run.deleteMany({ where: { id } });
    return Response.json({ ok: true });
  });
}
