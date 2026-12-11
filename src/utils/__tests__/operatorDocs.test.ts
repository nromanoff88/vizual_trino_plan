import { describe, expect, it } from 'vitest';
import { getPlanNodeDoc, getRuntimeOperatorDoc } from '@/utils/operatorDocs';

describe('operatorDocs', () => {
  const samplePlanNodes = [
    'DynamicFilterSource',
    'FilterProject',
    'InnerJoin',
    'LocalExchange',
    'Output',
    'Project',
    'RemoteSource',
    'RightJoin',
    'RowNumber',
    'ScanFilter',
    'TableCommit',
    'TableScan',
    'TableWriter',
    'TopNRanking',
  ];

  const sampleRuntimeOperators = [
    'DynamicFilterSourceOperator',
    'ExchangeOperator',
    'FilterAndProjectOperator',
    'HashBuilderOperator',
    'LocalExchangeSinkOperator',
    'LocalExchangeSourceOperator',
    'LookupJoinOperator',
    'LookupOuterOperator',
    'PartitionedOutputOperator',
    'RowNumberOperator',
    'ScanFilterAndProjectOperator',
    'TableScanOperator',
    'TaskOutputOperator',
    'TopNRankingOperator',
  ];

  it('has exact non-fallback EN/RU docs for all Trino plan nodes in sample', () => {
    for (const name of samplePlanNodes) {
      const doc = getPlanNodeDoc(name);
      expect(doc.isFallback).toBe(false);
      expect(doc.category.length).toBeGreaterThan(0);
      expect(doc.summary.en.length).toBeGreaterThan(10);
      expect(doc.summary.ru.length).toBeGreaterThan(10);
      expect(doc.watchFor.en.length).toBeGreaterThan(10);
      expect(doc.watchFor.ru.length).toBeGreaterThan(10);
    }
  });

  it('has EN/RU descriptions for all runtime operator types in sample', () => {
    for (const opType of sampleRuntimeOperators) {
      const doc = getRuntimeOperatorDoc(opType);
      expect(doc).not.toBeNull();
      expect(doc!.en.length).toBeGreaterThan(10);
      expect(doc!.ru.length).toBeGreaterThan(10);
    }
  });

  it('normalizes suffixes and provides smart fallback for unknown nodes', () => {
    const agg = getPlanNodeDoc('Aggregate(PARTIAL)');
    expect(agg.isFallback).toBe(false);
    expect(agg.category).toBe('Aggregation');

    const leftJoin = getPlanNodeDoc('LeftJoinNode');
    expect(leftJoin.isFallback).toBe(false);
    expect(leftJoin.category).toBe('Join');

    const customJoin = getPlanNodeDoc('CustomConnectorJoin');
    expect(customJoin.isFallback).toBe(true);
    expect(customJoin.category).toBe('Join');

    const unknown = getPlanNodeDoc('TotallyCustomMagicStep');
    expect(unknown.isFallback).toBe(true);
    expect(unknown.summary.en).toContain('TotallyCustomMagicStep');
    expect(unknown.summary.ru).toContain('TotallyCustomMagicStep');
  });
});
