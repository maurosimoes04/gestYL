import express, { Request, Response } from 'express';
import { prisma } from '../config/prisma';

const router = express.Router();

// GET /encerramentos?mes=&ano=  ou  ?inicio=&fim=
router.get('/', async (req: Request, res: Response) => {
  const { mes, ano, inicio, fim } = req.query as any;
  const where: any = {};
  if (inicio && fim) {
    where.data = { gte: new Date(`${String(inicio).slice(0, 10)}T00:00:00`), lte: new Date(`${String(fim).slice(0, 10)}T00:00:00`) };
  } else if (mes && ano) {
    where.data = { gte: new Date(Number(ano), Number(mes) - 1, 1), lte: new Date(Number(ano), Number(mes), 0) };
  } else if (ano) {
    where.data = { gte: new Date(Number(ano), 0, 1), lte: new Date(Number(ano), 11, 31) };
  }
  const lista = await prisma.encerramentoSede.findMany({ where, orderBy: { data: 'asc' } });
  return res.json(lista);
});

// POST /encerramentos  { data, descricao? } — upsert por dia
router.post('/', async (req: Request, res: Response) => {
  const { data, descricao } = req.body || {};
  if (!data) return res.status(400).json({ error: 'data é obrigatória' });
  const dia = new Date(`${String(data).slice(0, 10)}T00:00:00`);
  if (isNaN(dia.getTime())) return res.status(400).json({ error: 'Data inválida' });
  const reg = await prisma.encerramentoSede.upsert({
    where: { data: dia },
    create: { data: dia, descricao: descricao || null },
    update: { descricao: descricao || null },
  });
  return res.json(reg);
});

// DELETE /encerramentos/:id
router.delete('/:id', async (req: Request, res: Response) => {
  await prisma.encerramentoSede.delete({ where: { id: parseInt(String(req.params.id), 10) } });
  return res.json({ ok: true });
});

export default router;
