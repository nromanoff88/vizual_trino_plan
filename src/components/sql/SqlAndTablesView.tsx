import { useMemo, useState } from 'react';
import { format as formatSql } from 'sql-formatter';
import { ArrowRight, Check, Copy, Database, FileCode2, TableProperties } from 'lucide-react';
import type { NormalizedPlan } from '@/types/plan';
import { formatNumber } from '@/parser/units';

interface SqlAndTablesViewProps {
  plan: NormalizedPlan;
}

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'JOIN', 'LEFT', 'RIGHT', 'INNER',
  'OUTER', 'FULL', 'CROSS', 'ON', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'AS', 'WITH',
  'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'UNION', 'ALL', 'DISTINCT', 'CASE',
  'WHEN', 'THEN', 'ELSE', 'END', 'OVER', 'PARTITION', 'ROW_NUMBER', 'RANK', 'DENSE_RANK',
  'CAST', 'TRY_CAST', 'COALESCE', 'TRUE', 'FALSE', 'CREATE', 'TABLE', 'DELETE', 'UPDATE',
  'MERGE', 'USING', 'MATCHED', 'DESC', 'ASC', 'BETWEEN', 'LIKE', 'EXISTS', 'FILTER',
]);

function highlightSqlLine(line: string): Array<{ text: string; cls: string }> {
  const tokens: Array<{ text: string; cls: string }> = [];
  const regex = /(--.*$)|('(?:''|[^'])*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let lastIndex = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(line)) !== null) {
    if (m.index > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, m.index), cls: 'text-slate-300' });
    }
    if (m[1]) {
      tokens.push({ text: m[1], cls: 'text-slate-500 italic' });
    } else if (m[2]) {
      tokens.push({ text: m[2], cls: 'text-emerald-300' });
    } else if (m[3]) {
      tokens.push({ text: m[3], cls: 'text-amber-300' });
    } else if (m[4]) {
      const upper = m[4].toUpperCase();
      tokens.push({
        text: m[4],
        cls: SQL_KEYWORDS.has(upper) ? 'text-sky-400 font-semibold' : 'text-slate-200',
      });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), cls: 'text-slate-300' });
  }
  return tokens.length > 0 ? tokens : [{ text: ' ', cls: '' }];
}

export function SqlAndTablesView({ plan }: SqlAndTablesViewProps) {
  const [formattedMode, setFormattedMode] = useState(true);
  const [copied, setCopied] = useState(false);

  const displayedSql = useMemo(() => {
    if (!plan.sql) return '-- No SQL recorded';
    if (!formattedMode) return plan.sql;
    try {
      return formatSql(plan.sql, { language: 'trino', tabWidth: 2, keywordCase: 'upper' });
    } catch {
      return plan.sql;
    }
  }, [plan.sql, formattedMode]);

  const sqlLines = useMemo(() => displayedSql.split('\n'), [displayedSql]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(displayedSql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  return (
    <div className="h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* SQL Query Card */}
        <section className="rounded-xl border border-slate-800 bg-[#111827] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0d1322] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <FileCode2 className="h-4 w-4 text-sky-400" />
              <h2 className="text-sm font-semibold text-slate-100">SQL Query</h2>
              {plan.meta.queryType && (
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-sky-300 border border-slate-700">
                  {plan.meta.queryType}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex rounded-md border border-slate-700 bg-slate-900 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setFormattedMode(true)}
                  className={`rounded px-2 py-0.5 cursor-pointer ${
                    formattedMode ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Formatted
                </button>
                <button
                  type="button"
                  onClick={() => setFormattedMode(false)}
                  className={`rounded px-2 py-0.5 cursor-pointer ${
                    !formattedMode ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Raw
                </button>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <div className="max-h-[420px] overflow-auto bg-[#090d16] p-3 font-mono text-xs leading-relaxed">
            {sqlLines.map((line, idx) => (
              <div key={idx} className="flex">
                <span className="w-10 shrink-0 select-none pr-3 text-right text-slate-600">
                  {idx + 1}
                </span>
                <span className="whitespace-pre">
                  {highlightSqlLine(line).map((tok, ti) => (
                    <span key={ti} className={tok.cls}>
                      {tok.text}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Input Tables */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Input Tables ({plan.inputs.length})
            </h2>
          </div>

          {plan.inputs.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 text-xs text-slate-400">
              No input tables recorded.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {plan.inputs.map((inp, idx) => {
                const ci = inp.connectorInfo ?? {};
                const ciEntries = Object.entries(ci);
                return (
                  <div
                    key={`${inp.catalogName}.${inp.schema}.${inp.table}-${idx}`}
                    className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-mono text-xs font-semibold text-slate-100 break-all">
                        {inp.catalogName}.{inp.schema}.{inp.table}
                      </div>
                      <span className="shrink-0 rounded bg-emerald-950/70 border border-emerald-700/60 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                        {inp.connectorName}
                      </span>
                    </div>

                    {ciEntries.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-lg border border-slate-800/80 bg-[#0b111e] p-2.5 text-[11px] font-mono">
                        {ciEntries.map(([k, v]) => {
                          let display = Array.isArray(v) ? v.join(', ') : String(v);
                          if (
                            (k === 'totalRecords' || k === 'totalDataFiles') &&
                            !Number.isNaN(Number(v))
                          ) {
                            display = formatNumber(Number(v));
                          }
                          return (
                            <div key={k} className="min-w-0">
                              <div className="truncate text-[10px] text-slate-500" title={k}>
                                {k}
                              </div>
                              <div className="truncate text-slate-200" title={display}>
                                {display}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {inp.columns.length > 0 && (
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase text-slate-500">
                          Accessed Columns ({inp.columns.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {inp.columns.map((c) => (
                            <span
                              key={c.name}
                              className="rounded border border-slate-800 bg-[#0b111e] px-2 py-0.5 font-mono text-[11px] text-slate-300"
                            >
                              {c.name} <span className="text-sky-400">{c.type}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Output Table & Column Lineage */}
        {plan.output && (
          <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TableProperties className="h-4 w-4 text-violet-400" />
                <h2 className="text-sm font-semibold text-slate-100">
                  Output Table & Column Lineage
                </h2>
              </div>
              <span className="font-mono text-xs text-violet-300">
                {plan.output.catalogName}.{plan.output.schema}.{plan.output.table}
              </span>
            </div>

            {plan.output.columns.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#0b111e] text-[10px] uppercase text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2">Target Column</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Source Lineage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {plan.output.columns.map((col, idx) => (
                      <tr key={`${col.column.name}-${idx}`} className="hover:bg-slate-800/30">
                        <td className="px-3 py-2 font-semibold text-slate-200">{col.column.name}</td>
                        <td className="px-3 py-2 text-sky-400">{col.column.type}</td>
                        <td className="px-3 py-2 text-slate-300">
                          {col.sourceColumns.length === 0 ? (
                            <span className="text-slate-500 italic">literal / expression</span>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {col.sourceColumns.map((sc, si) => (
                                <span
                                  key={si}
                                  className="inline-flex items-center gap-1 rounded bg-[#0b111e] px-2 py-0.5 text-[11px] border border-slate-800"
                                >
                                  <ArrowRight className="h-3 w-3 text-slate-500" />
                                  <span className="text-slate-400">{sc.tableName}.</span>
                                  <span className="text-emerald-300">{sc.columnName}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Referenced Tables & Routines */}
        {(plan.referencedTables.length > 0 || plan.routines.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {plan.referencedTables.length > 0 && (
              <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Referenced Tables ({plan.referencedTables.length})
                </h3>
                <div className="space-y-2">
                  {plan.referencedTables.map((rt, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-800/80 bg-[#0b111e] p-2.5 text-xs font-mono"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-200">
                          {rt.catalog}.{rt.schema}.{rt.table}
                        </span>
                        {rt.authorization && (
                          <span className="text-[10px] text-slate-400">auth: {rt.authorization}</span>
                        )}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-500">
                        Columns: {rt.columns.map((c) => c.column).join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {plan.routines.length > 0 && (
              <section className="rounded-xl border border-slate-800 bg-[#111827] p-4 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Routines / Functions ({plan.routines.length})
                </h3>
                <div className="space-y-1.5">
                  {plan.routines.map((r, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-[#0b111e] px-3 py-2 text-xs font-mono"
                    >
                      <span className="text-sky-300">{r.routine}</span>
                      {r.authorization && (
                        <span className="text-[10px] text-slate-400">{r.authorization}</span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
