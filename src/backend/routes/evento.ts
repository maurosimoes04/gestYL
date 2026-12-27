import express from 'express';
import { prisma } from '../config/prisma';
import { getLogoBuffer, getWhiteLogoBuffer } from '../utils/logo';
import { drawDetailTable } from '../utils/pdfTable';
import { entidadeReceita } from '../utils/receitaEntidade';

const router = express.Router();

const PROCESSO_FIELDS = ['nome', 'tipo', 'descricao', 'data_inicio', 'data_fim', 'departamento', 'estado',
                         'pessoaId', 'entidadeFinanciadoraId', 'numeroProcesso', 'valorAprovado',
                         'contaSncReceitaId', 'contaSncDespesaId'];

function sanitizeProcesso(body: any) {
  const payload: any = {};
  for (const k of PROCESSO_FIELDS) {
    const v = body[k];
    if (v === '' || v === null || v === undefined) continue;
    payload[k] = v;
  }
  if (payload.data_inicio) payload.data_inicio = new Date(payload.data_inicio);
  if (payload.data_fim) payload.data_fim = new Date(payload.data_fim);
  if (payload.pessoaId) payload.pessoaId = Number(payload.pessoaId);
  if (payload.entidadeFinanciadoraId) payload.entidadeFinanciadoraId = Number(payload.entidadeFinanciadoraId);
  if (payload.contaSncReceitaId) payload.contaSncReceitaId = Number(payload.contaSncReceitaId);
  if (payload.contaSncDespesaId) payload.contaSncDespesaId = Number(payload.contaSncDespesaId);
  if (payload.valorAprovado !== undefined) payload.valorAprovado = parseFloat(payload.valorAprovado);
  return payload;
}

// Alocações orçamentais: processo origem -> destinos [{destinoId, valor}].
// Devolve null se o campo não vier no body (não mexer nas alocações existentes).
function parseAlocacoes(body: any): { destinoId: number; valor: number }[] | null {
  const raw = body.alocacoes;
  if (raw === undefined) return null;
  let arr: any[] = [];
  try { arr = JSON.parse(typeof raw === 'string' ? raw : JSON.stringify(raw)); } catch { return null; }
  if (!Array.isArray(arr)) return [];
  return arr
    .map(a => ({ destinoId: Number(a.destinoId), valor: parseFloat(a.valor) }))
    .filter(a => Number.isInteger(a.destinoId) && a.destinoId > 0 && !isNaN(a.valor) && a.valor > 0);
}

async function replaceAlocacoes(origemId: number, alocacoes: { destinoId: number; valor: number }[]) {
  const limpas = alocacoes.filter(a => a.destinoId !== origemId); // nunca a si próprio
  await prisma.processoAlocacao.deleteMany({ where: { origemId } });
  if (limpas.length) {
    await prisma.processoAlocacao.createMany({
      data: limpas.map(a => ({ origemId, destinoId: a.destinoId, valor: a.valor })),
      skipDuplicates: true,
    });
  }
}

router.post('/', async (req, res) => {
  try {
    const payload = sanitizeProcesso(req.body);
    if (!payload.nome) return res.status(400).json({ error: 'Nome do processo é obrigatório' });
    if (!payload.tipo) payload.tipo = 'Evento';
    const evento = await prisma.evento.create({ data: payload });
    const aloc = parseAlocacoes(req.body);
    if (aloc && aloc.length) await replaceAlocacoes(evento.id, aloc);
    res.status(201).json(evento);
  } catch (err: any) {
    console.error('Erro criar processo:', err.message || err);
    const msg = err.message?.includes('Argument') ? 'Campos obrigatórios em falta (nome)'
      : err.message || 'Erro desconhecido ao criar processo';
    res.status(400).json({ error: msg });
  }
});

router.get('/', async (_req, res) => {
  try {
    const eventos = await prisma.evento.findMany({
      include: { pessoa: { select: { id: true, nome: true } } },
    });
    // Totais por processo: recebido (receitas associadas) e gasto (despesas associadas).
    const [recs, gastos] = await Promise.all([
      prisma.receitaEvento.groupBy({ by: ['eventoId'], _sum: { valor: true } }),
      prisma.faturaEvento.groupBy({ by: ['eventoId'], _sum: { valor: true } }),
    ]);
    const recMap: Record<number, number> = {};
    recs.forEach(r => { recMap[r.eventoId] = Number(r._sum.valor ?? 0); });
    const gastoMap: Record<number, number> = {};
    gastos.forEach(g => { gastoMap[g.eventoId] = Number(g._sum.valor ?? 0); });
    res.json(eventos.map(e => ({ ...e, recebido: recMap[e.id] ?? 0, gasto: gastoMap[e.id] ?? 0 })));
  } catch (err) {
    res.status(500).json({ error: 'Erro ao listar eventos' });
  }
});

// Rotas específicas ANTES de /:id
router.get('/:id/details', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const evento = await prisma.evento.findUnique({
      where: { id },
      include: {
        faturaEventos: {
          include: { fatura: { include: { contaSnc: { select: { codigo: true, nome: true } }, entidade: { select: { id: true, nome: true } } } } },
          orderBy: { fatura: { data: 'desc' } },
        },
        receitaEventos: {
          include: { receita: { include: { contaSnc: { select: { codigo: true, nome: true } } } } },
          orderBy: { receita: { data: 'desc' } },
        },
        alocacoesComoOrigem: {
          include: { destino: { select: { id: true, nome: true, tipo: true, estado: true } } },
        },
        alocacoesComoDestino: {
          include: { origem: { select: { id: true, nome: true, tipo: true } } },
        },
      },
    });
    if (!evento) return res.status(404).json({ error: 'Evento não encontrado' });

    const toNum = (v: any) => Number(v) || 0;
    const faturas = evento.faturaEventos.map(fe => ({ ...fe.fatura, valorEvento: toNum(fe.valor) }));
    const receitas = evento.receitaEventos.map(re => ({ ...re.receita, valorEvento: toNum(re.valor) }));
    const totalDespesas = evento.faturaEventos.reduce((s, fe) => s + toNum(fe.valor), 0);
    const totalReceitas = evento.receitaEventos.reduce((s, re) => s + toNum(re.valor), 0);

    // Distribuição orçamental: para onde este processo (origem) afeta orçamento,
    // e por que processos (origens) este é financiado.
    // Para a execução orçamental (Fase 2), juntamos o gasto/receita REAIS de cada destino.
    const destinoIds = evento.alocacoesComoOrigem.map(a => a.destinoId);
    const gastoPorDestino: Record<number, number> = {};
    const receitaPorDestino: Record<number, number> = {};
    if (destinoIds.length) {
      const [gastos, recs] = await Promise.all([
        prisma.faturaEvento.groupBy({ by: ['eventoId'], where: { eventoId: { in: destinoIds } }, _sum: { valor: true } }),
        prisma.receitaEvento.groupBy({ by: ['eventoId'], where: { eventoId: { in: destinoIds } }, _sum: { valor: true } }),
      ]);
      gastos.forEach(g => { gastoPorDestino[g.eventoId] = toNum(g._sum.valor); });
      recs.forEach(r => { receitaPorDestino[r.eventoId] = toNum(r._sum.valor); });
    }

    const distribuicao = evento.alocacoesComoOrigem.map(a => ({
      id: a.id, destinoId: a.destinoId, valor: toNum(a.valor), destino: a.destino,
      gastoReal: gastoPorDestino[a.destinoId] || 0,
      receitaReal: receitaPorDestino[a.destinoId] || 0,
    }));
    const financiadoPor = evento.alocacoesComoDestino.map(a => ({ id: a.id, origemId: a.origemId, valor: toNum(a.valor), origem: a.origem }));
    const totalDistribuido = distribuicao.reduce((s, a) => s + a.valor, 0);
    const totalFinanciado = financiadoPor.reduce((s, a) => s + a.valor, 0);
    const totalGastoDestinos = distribuicao.reduce((s, a) => s + a.gastoReal, 0);

    res.json({
      evento: { ...evento, faturaEventos: undefined, receitaEventos: undefined, alocacoesComoOrigem: undefined, alocacoesComoDestino: undefined },
      faturas,
      receitas,
      distribuicao,
      financiadoPor,
      resumo: { totalDespesas, totalReceitas, saldo: totalReceitas - totalDespesas, totalDistribuido, totalFinanciado, totalGastoDestinos },
    });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao obter detalhes do evento' });
  }
});

router.get('/:id/pdf', async (req, res) => {
  try {
    const { default: PDFDocument } = await import('pdfkit');
    const id = Number(req.params.id);
    const evento = await prisma.evento.findUnique({
      where: { id },
      include: {
        entidadeFinanciadora: { select: { id: true, nome: true, nif: true } },
        contaSncReceita: { select: { codigo: true, nome: true } },
        contaSncDespesa: { select: { codigo: true, nome: true } },
        faturaEventos: {
          include: {
            fatura: {
              include: {
                contaSnc: { select: { codigo: true, nome: true } },
                entidade: { select: { nome: true, nif: true } },
              },
            },
          },
          orderBy: { fatura: { data: 'desc' } },
        },
        receitaEventos: {
          include: {
            receita: {
              include: {
                contaSnc: { select: { codigo: true, nome: true } },
                entidade: { select: { nome: true, nif: true } },
              },
            },
          },
          orderBy: { receita: { data: 'desc' } },
        },
        alocacoesComoOrigem: { select: { destinoId: true, valor: true } },
        alocacoesComoDestino: { select: { valor: true } },
      },
    });
    if (!evento) return res.status(404).json({ error: 'Processo não encontrado' });

    const { faturaEventos, receitaEventos, alocacoesComoOrigem, alocacoesComoDestino, ...eventoData } = evento;
    const faturas = faturaEventos.map(fe => ({ ...fe.fatura, valorEvento: Number(fe.valor) }));
    const receitas = receitaEventos.map(re => ({ ...re.receita, valorEvento: Number(re.valor) }));
    const toNum = (v: any) => Number(v) || 0;
    const fmt = (v: number) => `${v.toFixed(2).replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1 ')} €`;
    const fmtDate = (d: string | Date) => new Date(d).toLocaleDateString('pt-PT');
    const totalDespesas = faturas.reduce((s, f) => s + toNum(f.valorEvento), 0);
    const totalReceitas = receitas.reduce((s, r) => s + toNum(r.valorEvento), 0);
    // Financiamento recebido de subsídios/projetos e gasto real nas atividades financiadas.
    const totalFinanciado = alocacoesComoDestino.reduce((s, a) => s + toNum(a.valor), 0);
    const destinoIds = alocacoesComoOrigem.map(a => a.destinoId);
    let totalGastoDestinos = 0;
    if (destinoIds.length) {
      const gd = await prisma.faturaEvento.groupBy({ by: ['eventoId'], where: { eventoId: { in: destinoIds } }, _sum: { valor: true } });
      totalGastoDestinos = gd.reduce((s, g) => s + toNum(g._sum.valor), 0);
    }
    const tipo = (eventoData as any).tipo || 'Evento';
    const aprovadoPdf = Number((eventoData as any).valorAprovado) || 0;
    const gastoSubsidio = totalDespesas + totalGastoDestinos;      // aplicado num subsídio
    const porAplicar = aprovadoPdf - gastoSubsidio;
    const saldoGestao = totalReceitas + totalFinanciado - totalDespesas;
    const estado = (eventoData as any).estado || '';

    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    res.header('Content-Type', 'application/pdf');
    res.attachment(`${tipo.toLowerCase().replace(/\s+/g, '-')}-${eventoData.nome.replace(/\s+/g, '-').toLowerCase()}.pdf`);
    doc.pipe(res);

    // === Cabeçalho ===
    const logo = await getWhiteLogoBuffer() || await getLogoBuffer();
    doc.rect(40, 30, 515, 70).fill('#4f46e5');
    if (logo) try { doc.image(logo, 48, 32, { height: 66 }); } catch {}
    doc.fillColor('#ffffff').fontSize(10).font('Helvetica').text(tipo.toUpperCase(), 200, 40, { width: 345, align: 'right', characterSpacing: 2 });
    doc.fontSize(17).font('Helvetica-Bold').text(eventoData.nome, 200, 54, { width: 345, align: 'right' });
    const dataInicio = eventoData.data_inicio ? fmtDate(eventoData.data_inicio) : '';
    const dataFim = eventoData.data_fim ? fmtDate(eventoData.data_fim) : '';
    const periodo = dataInicio && dataFim ? `${dataInicio} — ${dataFim}` : dataInicio || dataFim || 'Sem data definida';
    doc.fontSize(10).font('Helvetica').text(periodo, 200, 78, { width: 345, align: 'right' });
    doc.y = 115;
    doc.fillColor('#0a0a0a').strokeColor('#0a0a0a');

    // === Metadados específicos de Subsídio ===
    if (tipo === 'Subsídio') {
      doc.rect(40, doc.y, 515, 60).fill('#eef2ff').stroke();
      const y0 = doc.y + 10;
      doc.fillColor('#4338ca').fontSize(8).font('Helvetica-Bold').text('ENTIDADE FINANCIADORA', 50, y0, { characterSpacing: 1 });
      doc.fillColor('#0a0a0a').fontSize(11).font('Helvetica-Bold').text((eventoData as any).entidadeFinanciadora?.nome || '—', 50, y0 + 12);

      doc.fillColor('#4338ca').fontSize(8).font('Helvetica-Bold').text('Nº PROCESSO', 240, y0, { characterSpacing: 1 });
      doc.fillColor('#0a0a0a').fontSize(11).font('Helvetica').text((eventoData as any).numeroProcesso || '—', 240, y0 + 12);

      doc.fillColor('#4338ca').fontSize(8).font('Helvetica-Bold').text('VALOR APROVADO', 400, y0, { characterSpacing: 1 });
      doc.fillColor('#0a0a0a').fontSize(11).font('Helvetica-Bold').text((eventoData as any).valorAprovado ? fmt(Number((eventoData as any).valorAprovado)) : '—', 400, y0 + 12);

      doc.y = y0 + 50;
      doc.fillColor('#0a0a0a').strokeColor('#0a0a0a');
    }

    // === KPIs ===
    doc.moveDown(0.5);
    const kpiY = doc.y;
    const kpiW = (515 - 10) / 3;
    const drawKPI = (x: number, label: string, value: string, bg: string, fg: string) => {
      doc.rect(x, kpiY, kpiW, 60).fill(bg).stroke();
      doc.fillColor(fg).fontSize(8).font('Helvetica-Bold').text(label.toUpperCase(), x + 12, kpiY + 10, { characterSpacing: 1.3 });
      doc.fontSize(17).font('Helvetica-Bold').text(value, x + 12, kpiY + 25);
    };
    if (tipo === 'Subsídio') {
      drawKPI(40, 'Aprovado', aprovadoPdf ? fmt(aprovadoPdf) : '—', '#eef2ff', '#3730a3');
      drawKPI(40 + kpiW + 5, 'Recebido', fmt(totalReceitas), '#dcfce7', '#166534');
      drawKPI(40 + 2 * (kpiW + 5), 'Gasto / aplicado', fmt(gastoSubsidio), '#fee2e2', '#991b1b');
    } else {
      const temFin = totalFinanciado > 0.005;
      drawKPI(40, temFin ? 'Receitas próprias' : 'Receitas', fmt(totalReceitas), '#dcfce7', '#166534');
      drawKPI(40 + kpiW + 5, 'Despesas', fmt(totalDespesas), '#fee2e2', '#991b1b');
      drawKPI(40 + 2 * (kpiW + 5), 'Saldo', fmt(saldoGestao), saldoGestao >= 0 ? '#dcfce7' : '#fee2e2', saldoGestao >= 0 ? '#166534' : '#991b1b');
    }
    doc.y = kpiY + 70;
    doc.fillColor('#0a0a0a').strokeColor('#0a0a0a');

    // Financiamento de subsídios (eventos/projetos) — incluído no saldo.
    if (tipo !== 'Subsídio' && totalFinanciado > 0.005) {
      doc.fontSize(9).fillColor('#3730a3').text(`Financiamento de subsídios (incluído no saldo): ${fmt(totalFinanciado)}`, 40, doc.y);
      doc.y += 16;
      doc.fillColor('#0a0a0a');
    }

    // === Progresso / aplicação para Subsídios ===
    if (tipo === 'Subsídio' && aprovadoPdf) {
      const pct = Math.min(100, (totalReceitas / aprovadoPdf) * 100);
      doc.fontSize(9).fillColor('#4b5563').text(`Recebido vs aprovado: ${pct.toFixed(1)}%`, 40, doc.y);
      doc.y += 14;
      doc.rect(40, doc.y, 515, 8).fill('#eef2ff');
      doc.rect(40, doc.y, 515 * (pct / 100), 8).fill('#4f46e5');
      doc.y += 16;
      doc.fontSize(9).fillColor(porAplicar >= -0.005 ? '#3730a3' : '#991b1b')
         .text(`${porAplicar >= -0.005 ? 'Por aplicar / justificar' : 'Gasto acima do aprovado'}: ${fmt(Math.abs(porAplicar))}`, 40, doc.y);
      doc.y += 20;
      doc.fillColor('#0a0a0a');
    }

    // === Descrição / departamento ===
    if (eventoData.descricao) {
      doc.moveDown(0.5);
      doc.fontSize(9).font('Helvetica-Oblique').fillColor('#4b5563').text(eventoData.descricao, { width: 515 });
      doc.fillColor('#0a0a0a');
    }
    if (eventoData.departamento || estado) {
      doc.moveDown(0.3);
      const parts: string[] = [];
      if (eventoData.departamento) parts.push(`Departamento: ${eventoData.departamento}`);
      if (estado) parts.push(`Estado: ${estado}`);
      doc.fontSize(9).font('Helvetica').fillColor('#6b7280').text(parts.join('  ·  '));
      doc.fillColor('#0a0a0a');
    }
    doc.moveDown(0.8);

    // === Receitas ===
    if (receitas.length > 0) {
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#166534').text('Receitas associadas');
      doc.moveDown(0.3);
      drawDetailTable(doc, {
        columns: [
          { header: 'Data',       key: 'data',       width: 56 },
          { header: 'Descrição',  key: 'titulo',     width: 130 },
          { header: 'Financiador',key: 'entidade',   width: 100 },
          { header: 'Conta SNC',  key: 'snc',        width: 95 },
          { header: 'Estado',     key: 'estado',     width: 60 },
          { header: 'Valor',      key: 'valor',      width: 74, align: 'right' },
        ],
        zebra: true,
        rows: receitas.map((r: any) => ({
          data: fmtDate(r.data),
          titulo: r.titulo || '-',
          entidade: entidadeReceita(r),
          snc: r.contaSnc ? `${r.contaSnc.codigo} — ${r.contaSnc.nome}` : '—',
          estado: r.estado || '-',
          valor: fmt(toNum(r.valorEvento)),
        })),
        totalRow: { data: '', titulo: 'Total', entidade: '', snc: '', estado: '', valor: fmt(totalReceitas) },
        totalColor: '#166534',
      });
      doc.moveDown(0.5).fillColor('#0a0a0a').strokeColor('#0a0a0a');
    }

    // === Despesas ===
    if (faturas.length > 0) {
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#991b1b').text('Despesas associadas');
      doc.moveDown(0.3);
      drawDetailTable(doc, {
        columns: [
          { header: 'Data',       key: 'data',       width: 56 },
          { header: 'Nº doc.',    key: 'numero',     width: 60 },
          { header: 'Descrição',  key: 'titulo',     width: 95 },
          { header: 'Fornecedor', key: 'entidade',   width: 95 },
          { header: 'Conta SNC',  key: 'snc',        width: 95 },
          { header: 'Estado',     key: 'estado',     width: 40 },
          { header: 'Valor',      key: 'valor',      width: 74, align: 'right' },
        ],
        zebra: true,
        rows: faturas.map((f: any) => ({
          data: fmtDate(f.data),
          numero: f.numero || '-',
          titulo: f.titulo || '-',
          entidade: f.entidade?.nome || f.fornecedor || '-',
          snc: f.contaSnc ? `${f.contaSnc.codigo} — ${f.contaSnc.nome}` : '—',
          estado: f.estado || '-',
          valor: fmt(toNum(f.valorEvento)),
        })),
        totalRow: { data: '', numero: '', titulo: 'Total', entidade: '', snc: '', estado: '', valor: fmt(totalDespesas) },
        totalColor: '#991b1b',
      });
      doc.moveDown(0.5).fillColor('#0a0a0a').strokeColor('#0a0a0a');
    }

    if (receitas.length === 0 && faturas.length === 0) {
      doc.moveDown(1);
      doc.fontSize(10).font('Helvetica-Oblique').fillColor('#9ca3af').text('Este processo ainda não tem receitas nem despesas associadas.');
    }

    // === Rodapé ===
    doc.fontSize(8).font('Helvetica').fillColor('#9ca3af')
       .text(`Gerado em ${new Date().toLocaleString('pt-PT')} · Gestor Young-Link`, 40, 800, { width: 515, align: 'center' });

    doc.end();
  } catch (err) {
    console.error('Erro ao gerar PDF processo:', err.message || err);
    res.status(500).json({ error: 'Erro ao gerar PDF do evento' });
  }
});

// Rotas genéricas /:id DEPOIS das específicas
router.get('/:id', async (req, res) => {
  try {
    const evento = await prisma.evento.findUnique({ where: { id: Number(req.params.id) } });
    if (!evento) return res.status(404).json({ error: 'Evento não encontrado' });
    res.json(evento);
  } catch (err) {
    res.status(500).json({ error: 'Erro ao obter evento' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const payload = sanitizeProcesso(req.body);
    const evento = await prisma.evento.update({
      where: { id },
      data: payload,
    });
    const aloc = parseAlocacoes(req.body);
    if (aloc !== null) await replaceAlocacoes(id, aloc);
    res.json(evento);
  } catch (err: any) {
    console.error('Erro atualizar processo:', err.message || err);
    res.status(400).json({ error: 'Erro ao atualizar processo' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const evento = await prisma.evento.findUnique({ where: { id } });
    if (!evento) return res.status(404).json({ error: 'Evento não encontrado' });

    await prisma.$transaction([
      prisma.eventoShare.deleteMany({ where: { eventoId: id } }),
      prisma.faturaEvento.deleteMany({ where: { eventoId: id } }),
      prisma.receitaEvento.deleteMany({ where: { eventoId: id } }),
      prisma.processoAlocacao.deleteMany({ where: { OR: [{ origemId: id }, { destinoId: id }] } }),
      prisma.evento.delete({ where: { id } }),
    ]);

    res.json({ message: 'Evento e registos associados removidos com sucesso' });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao remover evento' });
  }
});

export default router;
