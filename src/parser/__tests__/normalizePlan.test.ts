import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { normalizePlan } from '@/parser/normalizePlan';

describe('normalizePlan', () => {
  it('parses Trino 4xx stages.stages fixture with operator telemetry, skew, and hotspots', () => {
    const trino4xxFixture = {
      queryId: '20260101_120000_00001_demo1',
      state: 'FAILED',
      version: { version: '483' },
      queryType: 'INSERT',
      retryPolicy: 'TASK',
      query: 'INSERT INTO iceberg.ods.target_tbl SELECT * FROM iceberg.stage.src_tbl',
      errorType: 'INSUFFICIENT_RESOURCES',
      errorCode: {
        code: 131076,
        name: 'CLUSTER_OUT_OF_MEMORY',
        type: 'INSUFFICIENT_RESOURCES',
        fatal: false,
      },
      failureInfo: {
        type: 'io.trino.ExceededMemoryLimitException',
        message:
          'Cannot allocate enough memory for task 20260101_120000_00001_demo1.1.3.0. Reported peak memory reservation: 21484987274B.',
      },
      session: {
        user: 'etl_runner',
        source: 'airflow',
        catalog: 'iceberg',
        clientInfo: JSON.stringify({ dag_id: 'daily_etl_pipeline', task_id: 'load_ods' }),
        systemProperties: {},
        catalogProperties: {},
      },
      inputs: [
        {
          connectorName: 'iceberg',
          catalogName: 'iceberg',
          schema: 'stage',
          table: 'src_tbl',
          connectorInfo: {
            formatVersion: 2,
            totalRecords: '5000000',
            totalDataFiles: '864',
          },
          columns: [{ name: 'id', type: 'bigint' }],
        },
      ],
      queryStats: {
        elapsedTime: '15.00m',
        totalCpuTime: '1.50h',
        totalScheduledTime: '4.00h',
        totalBlockedTime: '2.00h',
        peakUserMemoryReservation: '40GB',
        peakTaskUserMemory: '20GB',
        physicalInputDataSize: '50GB',
        internalNetworkInputDataSize: '30GB',
        failedTasks: 1,
        failedCpuTime: '5.00m',
        dynamicFiltersStats: {
          dynamicFilterDomainStats: [
            {
              dynamicFilterId: 'df_101',
              simplifiedDomain: 'ALL',
              collectionDuration: '4.50m',
            },
          ],
          lazyDynamicFilters: 1,
          replicatedDynamicFilters: 0,
          totalDynamicFilters: 1,
          dynamicFiltersCompleted: 1,
        },
        optimizerRulesSummaries: [
          {
            rule: 'io.trino.sql.planner.iterative.rule.ReorderJoins',
            invocations: 2,
            applied: 1,
            totalTime: 15000000,
            failures: 0,
          },
        ],
        exchangeMetrics: {
          'external-exchange-1': {
            'FileSystemExchange.filesWrittenTotal': { total: 42 },
          },
        },
      },
      stages: {
        outputStageId: '20260101_120000_00001_demo1.0',
        stages: [
          {
            stageId: '20260101_120000_00001_demo1.0',
            state: 'ABORTED',
            subStages: ['20260101_120000_00001_demo1.1'],
            plan: {
              jsonRepresentation: JSON.stringify({
                id: '10',
                name: 'Output',
                descriptor: {},
                outputs: [{ name: 'rows', type: 'bigint' }],
                details: [],
                children: [
                  {
                    id: '11',
                    name: 'RemoteSource',
                    descriptor: { sourceFragmentIds: '[1]' },
                    outputs: [{ name: 'rows', type: 'bigint' }],
                    details: [],
                    children: [],
                  },
                ],
              }),
            },
            stageStats: {
              totalTasks: 0,
              operatorSummaries: [],
            },
            tasks: [],
          },
          {
            stageId: '20260101_120000_00001_demo1.1',
            state: 'FAILED',
            subStages: [],
            plan: {
              jsonRepresentation: JSON.stringify({
                id: '17',
                name: 'TopNRanking',
                descriptor: { rankingType: 'ROW_NUMBER' },
                outputs: [{ name: 'id', type: 'bigint' }],
                details: [],
                children: [],
              }),
              statsAndCosts: {
                stats: { '17': { outputRowCount: 1000000 } },
                costs: { '17': { cpuCost: 1000, maxMemory: 1048576, networkCost: 0 } },
              },
            },
            stageStats: {
              totalTasks: 4,
              completedTasks: 3,
              failedTasks: 1,
              totalCpuTime: '1.50h',
              totalScheduledTime: '4.00h',
              totalBlockedTime: '2.00h',
              peakUserMemoryReservation: '40GB',
              operatorSummaries: [
                {
                  stageId: '20260101_120000_00001_demo1.1',
                  pipelineId: 0,
                  operatorId: 1,
                  planNodeId: '17',
                  operatorType: 'TopNRankingOperator',
                  totalDrivers: 16,
                  addInputCpu: '40.00m',
                  getOutputCpu: '10.00m',
                  finishCpu: '0ns',
                  addInputWall: '1.00h',
                  getOutputWall: '20.00m',
                  finishWall: '0ns',
                  blockedWall: '30.00m',
                  peakUserMemoryReservation: '20GB',
                  inputDataSize: '10GB',
                  inputPositions: 5000000,
                  outputDataSize: '5GB',
                  outputPositions: 2500000,
                  metrics: {
                    'Input rows distribution': {
                      min: 100,
                      p01: 100,
                      p05: 200,
                      p10: 500,
                      p25: 1000,
                      p50: 5000,
                      p75: 10000,
                      p90: 25000,
                      p95: 50000,
                      p99: 100000,
                      max: 200000,
                      total: 16,
                    },
                    'CPU and scheduled time usage over time': {
                      startTimeEpochSeconds: 1767268800,
                      bucketWidthSeconds: 4,
                      cpuNanosBuckets: [1000000000, 2000000000],
                      wallNanosBuckets: [1500000000, 3000000000],
                    },
                  },
                },
              ],
            },
            tasks: [
              {
                taskStatus: {
                  taskId: '20260101_120000_00001_demo1.1.0.0',
                  state: 'FINISHED',
                  nodeId: 'worker-1',
                  peakMemoryReservation: '4GB',
                },
                stats: {
                  totalCpuTime: '10.00m',
                  elapsedTime: '5.00m',
                  firstStartTime: '2026-01-01T12:00:00.000Z',
                  endTime: '2026-01-01T12:05:00.000Z',
                },
              },
              {
                taskStatus: {
                  taskId: '20260101_120000_00001_demo1.1.1.0',
                  state: 'FINISHED',
                  nodeId: 'worker-2',
                  peakMemoryReservation: '5GB',
                },
                stats: {
                  totalCpuTime: '11.00m',
                  elapsedTime: '5.20m',
                  firstStartTime: '2026-01-01T12:00:01.000Z',
                  endTime: '2026-01-01T12:05:13.000Z',
                },
              },
              {
                taskStatus: {
                  taskId: '20260101_120000_00001_demo1.1.2.0',
                  state: 'FINISHED',
                  nodeId: 'worker-3',
                  peakMemoryReservation: '5GB',
                },
                stats: {
                  totalCpuTime: '12.00m',
                  elapsedTime: '5.50m',
                  firstStartTime: '2026-01-01T12:00:02.000Z',
                  endTime: '2026-01-01T12:05:32.000Z',
                },
              },
              {
                taskStatus: {
                  taskId: '20260101_120000_00001_demo1.1.3.0',
                  state: 'FAILED',
                  nodeId: 'worker-1',
                  peakMemoryReservation: '21484987274B',
                },
                stats: {
                  totalCpuTime: '45.00m',
                  elapsedTime: '12.00m',
                  firstStartTime: '2026-01-01T12:00:00.000Z',
                  endTime: '2026-01-01T12:12:00.000Z',
                },
              },
            ],
          },
        ],
      },
    };

    const plan = normalizePlan(trino4xxFixture);

    expect(plan.meta.queryId).toBe('20260101_120000_00001_demo1');
    expect(plan.meta.state).toBe('FAILED');
    expect(plan.meta.trinoVersion).toBe('483');
    expect(plan.meta.errorCode?.name).toBe('CLUSTER_OUT_OF_MEMORY');
    expect(plan.stages).toHaveLength(2);
    expect(plan.unmatchedOperatorCount).toBe(0);

    // RemoteSource links Stage 0 -> Stage 1
    expect(plan.planNodeMap['0:11'].remoteSourceStageIds).toEqual([
      '20260101_120000_00001_demo1.1',
    ]);

    // Stage 1 skew & outlier task
    const s1 = plan.stageMap['20260101_120000_00001_demo1.1'];
    expect(s1.tasks).toHaveLength(4);
    expect(s1.skew.peakMemory.max).toBe(21484987274);
    expect(s1.skew.peakMemory.outlierTaskId).toBe('20260101_120000_00001_demo1.1.3.0');
    expect(s1.skew.peakMemory.maxToMedianRatio).toBeGreaterThan(2.5);

    // Operator telemetry on TopNRanking #17
    const topNNode = plan.planNodeMap['1:17'];
    expect(topNNode.operators[0].operatorType).toBe('TopNRankingOperator');
    expect(topNNode.operators[0].timeSeries?.cpuNanosBuckets).toHaveLength(2);
    expect(topNNode.operators[0].distributions['Input rows distribution']).toBeDefined();

    // Hotspots & metadata
    expect(plan.hotspots.some((h) => h.category === 'failure')).toBe(true);
    expect(plan.hotspots.some((h) => h.category === 'skew' && h.target.stageId === s1.stageId)).toBe(
      true
    );
    expect(plan.hotspots.some((h) => h.category === 'dynamic_filter')).toBe(true);
    expect(plan.queryStats.optimizerRulesSummaries).toHaveLength(1);
    expect(plan.queryStats.exchangeMetrics).toHaveLength(1);
    expect(plan.inputs[0].connectorInfo?.totalDataFiles).toBe('864');
    expect(plan.session.clientInfoParsed?.dag_id).toBe('daily_etl_pipeline');
    expect(plan.workers).toHaveLength(3);
  });

  it('supports legacy Trino 3xx recursive outputStage without jsonRepresentation', () => {
    const legacyJson = {
      queryId: '20230101_000001_00001_abcde',
      state: 'FINISHED',
      version: '395',
      query: 'SELECT count(*) FROM hive.default.events',
      session: { user: 'analyst', catalog: 'hive', schema: 'default' },
      queryStats: {
        elapsedTime: '10.00s',
        totalCpuTime: '25.00s',
        totalScheduledTime: '30.00s',
        totalBlockedTime: '1.00s',
        peakUserMemoryReservation: '512MB',
      },
      outputStage: {
        stageId: '20230101_000001_00001_abcde.0',
        state: 'FINISHED',
        plan: {
          root: {
            '@type': 'output',
            id: '0',
            source: {
              '@type': 'remoteSource',
              id: '1',
              sourceFragmentIds: ['1'],
            },
          },
        },
        stageStats: {
          totalTasks: 1,
          completedTasks: 1,
          totalCpuTime: '1.00s',
          peakUserMemoryReservation: '10MB',
          operatorSummaries: [],
        },
        tasks: [],
        subStages: [
          {
            stageId: '20230101_000001_00001_abcde.1',
            state: 'FINISHED',
            plan: {
              root: {
                '@type': 'tableScan',
                id: '2',
                table: 'hive.default.events',
              },
            },
            stageStats: {
              totalTasks: 2,
              completedTasks: 2,
              totalCpuTime: '24.00s',
              peakUserMemoryReservation: '500MB',
              physicalInputDataSize: '2GB',
              operatorSummaries: [
                {
                  stageId: '20230101_000001_00001_abcde.1',
                  pipelineId: 0,
                  operatorId: 0,
                  planNodeId: '2',
                  operatorType: 'TableScanOperator',
                  totalDrivers: 4,
                  addInputCpu: '0ns',
                  getOutputCpu: '24.00s',
                  finishCpu: '0ns',
                  addInputWall: '0ns',
                  getOutputWall: '25.00s',
                  finishWall: '0ns',
                  blockedWall: '1.00s',
                  peakUserMemoryReservation: '500MB',
                  physicalInputDataSize: '2GB',
                  physicalInputPositions: 1000000,
                  outputDataSize: '500MB',
                  outputPositions: 1000000,
                },
              ],
            },
            tasks: [],
            subStages: [],
          },
        ],
      },
    };

    const plan = normalizePlan(legacyJson);
    expect(plan.stages).toHaveLength(2);
    expect(plan.outputStageId).toBe('20230101_000001_00001_abcde.0');
    expect(plan.planNodeMap['0:1'].remoteSourceStageIds).toEqual([
      '20230101_000001_00001_abcde.1',
    ]);
    expect(plan.planNodeMap['1:2'].totalCpuMs).toBe(24000);
    expect(plan.unmatchedOperatorCount).toBe(0);
  });

  const samplePath = path.resolve(process.cwd(), 'plans_example', 'plan1.json');
  it.skipIf(!fs.existsSync(samplePath))(
    'validates structural integrity of local sample plan when present',
    () => {
      const raw = JSON.parse(fs.readFileSync(samplePath, 'utf-8'));
      const plan = normalizePlan(raw);
      expect(plan.stages.length).toBeGreaterThan(0);
      expect(plan.planNodes.length).toBeGreaterThan(0);
      expect(plan.unmatchedOperatorCount).toBe(0);
      expect(plan.hotspots.length).toBeGreaterThan(0);
    }
  );
});
