import { useEffect, useState, useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card, KPI } from '@/components/ui/Card';
import { Table, THead, TBody, TH, TR, TD, Empty } from '@/components/ui/Table';
import { LoadingBlock } from '@/components/ui/Spinner';
import { apiGet } from '@/lib/api';
import { fmtData, fmtEuro } from '@/lib/format';
import type { Movimento } from '@/lib/types';

export function TesourariaPage() {
  const [items, setItems] = useState<Movimento[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try { setItems(await apiGet<Movimento[]>('/movimentos')); }
      finally { setLoading(false); }
    })();
  }, []);

  const [conta, setConta] = useState<string>('Banco');

  // Saldo por conta. Transferências internas (Banco ↔ Numerário ↔ A conciliar)
  // anulam-se no total, por isso o que interessa é o saldo de cada conta.
  const saldos = useMemo(() => {
    const acc: Record<string, number> = {};
    items.forEach(m => {
      const v = Number(m.valor) * (m.tipo === 'entrada' ? 1 : -1);
      acc[m.conta] = (acc[m.conta] || 0) + v;
    });
    const ordem = ['Banco', 'Numerário', 'Prestações (Klarna/Sequra)', 'A conciliar'];
    return Object.entries(acc).sort((a, b) => {
      const ia = ordem.indexOf(a[0]), ib = ordem.indexOf(b[0]);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a[0].localeCompare(b[0]);
    });
  }, [items]);

  const visiveis = useMemo(() => {
    const lst = conta === 'Todas' ? items : items.filter(m => m.conta === conta);
    return [...lst].sort((a, b) => String(b.data).localeCompare(String(a.data)) || b.id - a.id);
  }, [items, conta]);

  const hints: Record<string, string> = {
    'Banco': 'Igual ao extrato Millennium',
    'Numerário': 'Dinheiro em caixa',
    'A conciliar': 'Deve tender para 0 €',
    'Prestações (Klarna/Sequra)': 'Negativo = prestações ainda por pagar',
  };

  return (
    <>
      <PageHeader title="Tesouraria" subtitle={`${items.length} movimentos registados`} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        {saldos.map(([c, v]) => (
          <button key={c} type="button" onClick={() => setConta(c)} className={`text-left rounded-2xl ${conta === c ? 'ring-2 ring-brand' : ''}`}>
            <KPI label={c} value={fmtEuro(v)} accent={c === 'A conciliar' || c.startsWith('Prestações') ? 'brand' : v >= 0 ? 'good' : 'bad'} hint={hints[c]} />
          </button>
        ))}
      </div>
      <div className="mb-5 text-sm">
        <button type="button" className={`underline ${conta === 'Todas' ? 'font-semibold' : 'text-ink-soft'}`} onClick={() => setConta('Todas')}>Ver todos os movimentos</button>
      </div>

      {loading ? <LoadingBlock /> : visiveis.length === 0 ? (
        <Card><Empty>Sem movimentos.</Empty></Card>
      ) : (
        <Table>
          <THead><TH>Data</TH><TH>Tipo</TH><TH>Descrição</TH><TH>Conta</TH><TH align="right">Valor</TH></THead>
          <TBody>
            {visiveis.map(m => (
              <TR key={m.id}>
                <TD mono>{fmtData(m.data)}</TD>
                <TD>
                  {m.tipo === 'entrada'
                    ? <span className="inline-flex items-center gap-1 text-good text-xs font-semibold"><ArrowUpRight className="w-3.5 h-3.5" />Entrada</span>
                    : <span className="inline-flex items-center gap-1 text-bad-ink text-xs font-semibold"><ArrowDownRight className="w-3.5 h-3.5" />Saída</span>}
                </TD>
                <TD>
                  <div className="font-medium">{m.descricao || '—'}</div>
                  {m.referencia && <div className="text-xs text-ink-muted">{m.referencia}</div>}
                </TD>
                <TD><span className="text-xs text-ink-soft">{m.conta}</span></TD>
                <TD align="right" mono className={`font-semibold ${m.tipo === 'entrada' ? 'text-good' : 'text-ink'}`}>
                  {m.tipo === 'entrada' ? '+' : '−'}{fmtEuro(m.valor)}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
    </>
  );
}
