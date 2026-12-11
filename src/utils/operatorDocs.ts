export type DocLang = 'en' | 'ru';

export interface LocalizedText {
  en: string;
  ru: string;
}

export interface PlanNodeDoc {
  category: string;
  summary: LocalizedText;
  watchFor: LocalizedText;
  isFallback?: boolean;
}

const PLAN_NODE_DOCS: Record<string, Omit<PlanNodeDoc, 'isFallback'>> = {
  RemoteSource: {
    category: 'Network / Shuffle',
    summary: {
      en: 'Receives partitioned or broadcast data over the network (or from an external FTE exchange) sent by upstream child stages into this stage.',
      ru: 'Принимает данные по сети (или из внешнего FTE exchange-хранилища), отправленные дочерними стейджами в текущий стейдж.',
    },
    watchFor: {
      en: 'High Blocked Time here usually means upstream stages are slow, not a bug in RemoteSource itself. Large Network Input indicates a heavy cross-node shuffle.',
      ru: 'Высокий Blocked Time здесь обычно означает ожидание медленных дочерних стейджей, а не проблему самого узла. Большой Network Input указывает на тяжёлый shuffle.',
    },
  },
  LocalExchange: {
    category: 'Local Shuffle',
    summary: {
      en: 'Redistributes rows across parallel driver threads within the same worker node (e.g., HASH, ROUND_ROBIN, or SINGLE) without crossing the network.',
      ru: 'Перераспределяет строки между параллельными потоками (drivers) внутри одной воркер-ноды (HASH, ROUND_ROBIN или SINGLE) без отправки по сети.',
    },
    watchFor: {
      en: 'High Blocked Time or Driver Skew indicates uneven partitioning keys or downstream backpressure inside the worker.',
      ru: 'Высокий Blocked Time или Driver Skew говорит о перекосе ключей партиционирования или о том, что следующий оператор не успевает забирать строки.',
    },
  },
  DynamicFilterSource: {
    category: 'Optimization',
    summary: {
      en: 'Collects min/max ranges or discrete values from the build side of a Join and pushes them down to TableScan stages to skip irrelevant partitions and row groups.',
      ru: 'Собирает диапазоны min/max или список значений со стороны сборки (build side) Join и отправляет их в TableScan, чтобы отсечь ненужные партиции и Parquet row groups.',
    },
    watchFor: {
      en: 'Check Dynamic Filters in Deep Dive: if domain becomes ALL, collection timed out or had too many distinct values and pruned zero data.',
      ru: 'Проверьте Dynamic Filters во вкладке Deep Dive: если домен схлопнулся в ALL, фильтр не отсёк данные, а время ожидания могло тормозить скан.',
    },
  },
  TableScan: {
    category: 'Storage I/O',
    summary: {
      en: 'Reads splits/files (e.g., Parquet, ORC, Iceberg) directly from object storage or a catalog connector.',
      ru: 'Читает файлы и сплиты (Parquet, ORC, Iceberg и др.) напрямую из объектного хранилища (S3/HDFS) или БД-коннектора.',
    },
    watchFor: {
      en: 'Watch Physical Input bytes and Physical Read Time. High bytes with few output rows means missing partition pruning, Parquet pushdown, or Dynamic Filtering.',
      ru: 'Смотрите на Physical Input и время чтения. Много прочитанных байт при малом выходе означает слабое отсечение партиций или отсутствие pushdown.',
    },
  },
  ScanFilter: {
    category: 'Storage I/O + Filter',
    summary: {
      en: 'Fuses TableScan with row-level predicate filtering right at the storage scan boundary to drop non-matching rows before downstream operators.',
      ru: 'Совмещает чтение таблицы (TableScan) с немедленной фильтрацией строк (WHERE), чтобы отбрасывать лишнее сразу при чтении из хранилища.',
    },
    watchFor: {
      en: 'Compare Physical Input Rows vs Output Rows to see filter selectivity; low selectivity with huge Physical Read suggests missing partitioning or clustering.',
      ru: 'Сравните Input Rows и Output Rows: если читается много гигабайт, а проходит мало строк — таблице не хватает партиционирования или сортировки.',
    },
  },
  ScanFilterProject: {
    category: 'Storage I/O + Transform',
    summary: {
      en: 'Combines storage scan, WHERE predicate filtering, and column projection/expressions into a single fused pipeline stage.',
      ru: 'Объединяет чтение из хранилища, фильтрацию WHERE и вычисление колонок/выражений в одном операторе без лишнего копирования данных.',
    },
    watchFor: {
      en: 'High Projection CPU time indicates expensive expressions (JSON parsing, regex, UUID/hash casts) evaluated per row during scan.',
      ru: 'Большое время Projection CPU означает тяжёлые вычисления на уровне строк (парсинг JSON, регулярки, касты) прямо во время чтения.',
    },
  },
  FilterProject: {
    category: 'Filter / Projection',
    summary: {
      en: 'Evaluates WHERE/HAVING filter predicates and computes projected columns or literal expressions on incoming pages.',
      ru: 'Применяет условия фильтрации (WHERE/HAVING) и вычисляет выражения/колонки для входящего потока строк.',
    },
    watchFor: {
      en: 'High CPU here usually points to expensive scalar functions, string/regex operations, or complex CASE expressions.',
      ru: 'Высокий CPU здесь обычно вызван тяжёлыми скалярными функциями, регулярными выражениями или сложными CASE-выражениями.',
    },
  },
  Filter: {
    category: 'Filter / Projection',
    summary: {
      en: 'Discards rows that do not satisfy the boolean filterPredicate.',
      ru: 'Отфильтровывает строки, которые не проходят условие filterPredicate.',
    },
    watchFor: {
      en: 'If placed late in the plan with high drop rate, check why predicate pushdown could not move it closer to TableScan.',
      ru: 'Если фильтр отбрасывает много строк уже после тяжёлых операторов, проверьте, почему оптимизатор не спустил его к TableScan.',
    },
  },
  Project: {
    category: 'Filter / Projection',
    summary: {
      en: 'Computes new expressions, casts, constants, or reorders/prunes output columns.',
      ru: 'Вычисляет новые колонки, приведения типов (CAST), константы или оставляет только нужные поля.',
    },
    watchFor: {
      en: 'Normally cheap; spike in CPU indicates expensive per-row UDFs, JSON extraction, or hash/UUID computations.',
      ru: 'Обычно дешёвый узел; скачок CPU сигнализирует о дорогих вычислениях на каждую строку (JSON, хэши, UDF).',
    },
  },
  InnerJoin: {
    category: 'Join',
    summary: {
      en: 'Builds a hash table from the right (build) child and probes it with the left (probe) child, emitting only matching rows.',
      ru: 'Строит хэш-таблицу по правой стороне (build side) и ищет совпадения для каждой строки левой стороны (probe side), пропуская только совпавшие.',
    },
    watchFor: {
      en: 'Watch Peak Memory on the build side (HashBuilderOperator) and Row Amplification (Out/In > 1x) if join keys have many duplicates.',
      ru: 'Следите за Peak Memory на стороне сборки (HashBuilderOperator) и Row Amplification (Out/In > 1x), если ключи джойна не уникальны.',
    },
  },
  LeftJoin: {
    category: 'Join',
    summary: {
      en: 'Preserves all rows from the left (probe) side while attaching matching rows from the right (build) hash table, or NULLs when unmatched.',
      ru: 'Сохраняет все строки левой стороны (probe side), присоединяя совпадения из хэш-таблицы правой стороны (build side) или NULL при отсутствии пары.',
    },
    watchFor: {
      en: 'Watch build-side Peak Memory and OOM risk if the larger table ended up on the build side due to missing table statistics.',
      ru: 'Следите за памятью build side: при устаревшей статистике оптимизатор может поставить большую таблицу в хэш-таблицу и вызвать OOM.',
    },
  },
  RightJoin: {
    category: 'Join',
    summary: {
      en: 'Builds a hash table on the right side, streams the left side, and uses LookupOuterOperator to emit unmatched right-side rows with NULLs.',
      ru: 'Строит хэш-таблицу по правой стороне, прогоняет через неё левую сторону, а затем через LookupOuterOperator довыдаёт несовпавшие строки правой стороны с NULL.',
    },
    watchFor: {
      en: 'Look closely at Peak Memory (HashBuilderOperator), spill, and Row Amplification. Unmatched outer tracking also adds extra memory overhead.',
      ru: 'Контролируйте Peak Memory (HashBuilderOperator), spill и Row Amplification; отслеживание несовпавших строк также требует дополнительной памяти.',
    },
  },
  FullJoin: {
    category: 'Join',
    summary: {
      en: 'Emits matched pairs plus unmatched rows from both left and right inputs, padding missing sides with NULLs.',
      ru: 'Выдаёт все совпавшие пары, а также несовпавшие строки как слева, так и справа (дополняя отсутствующие колонки NULL).',
    },
    watchFor: {
      en: 'Requires tracking matched keys on the build side; watch Peak Memory, spill, and key skew across tasks.',
      ru: 'Требует памяти под хэш-таблицу и флаги совпадений; проверяйте Peak Memory и перекос ключей (skew) по таскам.',
    },
  },
  CrossJoin: {
    category: 'Join',
    summary: {
      en: 'Produces the Cartesian product of left and right inputs (every left row paired with every right row) using nested loop.',
      ru: 'Выполняет декартово произведение (каждая строка слева соединяется с каждой строкой справа) через Nested Loop.',
    },
    watchFor: {
      en: 'Extremely dangerous if either side is not tiny — watch Row Amplification (Out/In) and CPU explosion.',
      ru: 'Очень опасен, если обе стороны не крошечные — резко взрывает Row Amplification (Out/In) и CPU.',
    },
  },
  SemiJoin: {
    category: 'Join',
    summary: {
      en: 'Evaluates IN / EXISTS subqueries by probing a hash table of keys without duplicating probe rows.',
      ru: 'Вычисляет подзапросы IN / EXISTS, проверяя наличие ключа в хэш-таблице без дублирования строк.',
    },
    watchFor: {
      en: 'Watch build-side Peak Memory when the subquery returns millions of distinct keys.',
      ru: 'Следите за памятью build side, если подзапрос IN/EXISTS возвращает миллионы уникальных значений.',
    },
  },
  SpatialJoin: {
    category: 'Join',
    summary: {
      en: 'Joins rows using geometric/spatial predicates (e.g., ST_Contains, ST_Intersects) via an in-memory spatial R-tree index.',
      ru: 'Соединяет строки по пространственным предикатам (ST_Contains, ST_Intersects) с помощью пространственного индекса в памяти.',
    },
    watchFor: {
      en: 'Spatial predicates are CPU-intensive; watch CPU Time and Peak Memory of the spatial index.',
      ru: 'Геометрические проверки очень тяжелы по CPU; следите за CPU Time и памятью под индекс.',
    },
  },
  MergeJoin: {
    category: 'Join',
    summary: {
      en: 'Joins two pre-sorted and identically partitioned streams in linear pass without building a large in-memory hash table.',
      ru: 'Соединяет два уже отсортированных и одинаково партиционированных потока за один проход без построения большой хэш-таблицы.',
    },
    watchFor: {
      en: 'Lower memory footprint than Hash Join, but sensitive to upstream sort cost and key skew.',
      ru: 'Требует мало памяти по сравнению с Hash Join, но чувствителен к стоимости сортировки и перекосу по ключам.',
    },
  },
  TopNRanking: {
    category: 'Window / Ranking',
    summary: {
      en: 'Computes partitioned ranking functions (ROW_NUMBER, RANK, DENSE_RANK) combined with a Top-N filter (e.g., WHERE rn <= k), keeping only top rows per partition in memory.',
      ru: 'Вычисляет оконные функции ранжирования (ROW_NUMBER, RANK, DENSE_RANK) вместе с фильтром Top-N (например, WHERE rn = 1), храня в памяти только лучшие строки для каждого ключа.',
    },
    watchFor: {
      en: 'Major OOM and skew magnet! If partitionBy keys are skewed (or empty/NULL), one task holds huge heaps in memory. Check Stage Task Skew.',
      ru: 'Частая причина OOM и перекоса! При перекосе ключа partitionBy (или множестве NULL) одна таска держит гигабайты в памяти. Проверьте Task Skew стейджа.',
    },
  },
  RowNumber: {
    category: 'Window / Ranking',
    summary: {
      en: 'Assigns sequential row numbers within each partition (optionally capped at maxRowCountPerPartition) without full sorting.',
      ru: 'Присваивает порядковый номер строкам внутри каждой партиции (с опциональным лимитом на партицию) без полной сортировки.',
    },
    watchFor: {
      en: 'Watch Peak Memory per task if partitions have high cardinality or strong key skew.',
      ru: 'Следите за Peak Memory на тасках при большом количестве уникальных ключей или сильном перекосе.',
    },
  },
  Window: {
    category: 'Window / Ranking',
    summary: {
      en: 'Buffers and partitions rows in memory to evaluate window functions (OVER PARTITION BY ... ORDER BY ...).',
      ru: 'Буферизует и сортирует строки внутри партиций для вычисления оконных функций (OVER PARTITION BY ... ORDER BY ...).',
    },
    watchFor: {
      en: 'High Peak Memory or OOM occurs when a single partition key has millions of rows or PARTITION BY is omitted.',
      ru: 'Вызывает скачки памяти и OOM, если в одной оконной партиции миллионы строк или отсутствует PARTITION BY.',
    },
  },
  Aggregate: {
    category: 'Aggregation',
    summary: {
      en: 'Groups rows by key and computes aggregate functions (COUNT, SUM, APPROX_DISTINCT, etc.) via hash table or streaming.',
      ru: 'Группирует строки по ключам и вычисляет агрегаты (COUNT, SUM, MAX и др.) через хэш-таблицу или потоково.',
    },
    watchFor: {
      en: 'FINAL/SINGLE high-cardinality GROUP BY can consume large Peak Memory or spill; skew in group keys overloads specific tasks.',
      ru: 'При большом числе уникальных ключей (high-cardinality GROUP BY) потребляет много памяти или уходит в spill; перекос ключей нагружает отдельные таски.',
    },
  },
  Aggregation: {
    category: 'Aggregation',
    summary: {
      en: 'Groups rows by key and computes aggregate functions (COUNT, SUM, MIN/MAX, etc.) in PARTIAL or FINAL mode.',
      ru: 'Группирует строки по ключам и вычисляет агрегаты (PARTIAL локально или FINAL после shuffle).',
    },
    watchFor: {
      en: 'Watch Peak Memory and Spill on high-cardinality GROUP BY or heavy distinct/array_agg accumulators.',
      ru: 'Проверяйте Peak Memory и Spill на группировках с миллионами уникальных ключей или тяжёлых функциях вроде array_agg.',
    },
  },
  Sort: {
    category: 'Memory / Sort',
    summary: {
      en: 'Buffers incoming rows and sorts them by ORDER BY columns before emitting.',
      ru: 'Накапливает входящие строки в памяти (или со сбросом на диск) и сортирует их по колонкам ORDER BY.',
    },
    watchFor: {
      en: 'Full Sort buffers the whole stream in memory/spill. If sorting globally on 1 task (SINGLE), it often becomes a bottleneck.',
      ru: 'Полная сортировка требует много памяти; глобальный ORDER BY на одной таске (SINGLE) часто становится узким местом.',
    },
  },
  PartialSort: {
    category: 'Memory / Sort',
    summary: {
      en: 'Sorts data within already pre-grouped prefix keys, avoiding buffering the entire input at once.',
      ru: 'Сортирует строки только внутри групп уже упорядоченного префикса ключей, не буферизуя весь поток целиком.',
    },
    watchFor: {
      en: 'High memory happens only if individual prefix groups are very large.',
      ru: 'Память растёт только если отдельные группы префикса очень велики.',
    },
  },
  TopN: {
    category: 'Memory / Sort',
    summary: {
      en: 'Maintains a bounded heap of the top N rows matching ORDER BY + LIMIT without sorting the full dataset.',
      ru: 'Держит в памяти компактную кучу (heap) только из N лучших строк для ORDER BY + LIMIT вместо полной сортировки.',
    },
    watchFor: {
      en: 'Very memory-efficient for small N, though very large N (e.g., LIMIT 10000000) behaves like a full Sort.',
      ru: 'Экономична по памяти при малом N, но при огромном LIMIT ведёт себя почти как полная сортировка.',
    },
  },
  Limit: {
    category: 'Flow Control',
    summary: {
      en: 'Passes through at most N rows and signals upstream operators to finish early.',
      ru: 'Пропускает не более N строк и сигнализирует вышестоящим операторам о досрочном завершении.',
    },
    watchFor: {
      en: 'If query still scans lots of data despite LIMIT, check blocking operators (Sort/Join/Aggregate) below it.',
      ru: 'Если запрос всё равно читает гигабайты при наличии LIMIT, проверьте блокирующие операторы (Sort/Join) ниже по плану.',
    },
  },
  Offset: {
    category: 'Flow Control',
    summary: {
      en: 'Skips the first N rows from the stream before forwarding subsequent rows.',
      ru: 'Пропускает первые N строк потока перед передачей остальных.',
    },
    watchFor: {
      en: 'Large OFFSET still forces upstream operators to produce and discard all skipped rows.',
      ru: 'Большой OFFSET всё равно заставляет нижние операторы сгенерировать и отбросить все пропущенные строки.',
    },
  },
  DistinctLimit: {
    category: 'Aggregation',
    summary: {
      en: 'Tracks seen keys in a hash set and stops as soon as N distinct rows are emitted.',
      ru: 'Собирает уникальные ключи в хэш-таблицу и завершает работу сразу после выдачи N различных строк.',
    },
    watchFor: {
      en: 'Watch Peak Memory if N is huge.',
      ru: 'Следите за Peak Memory, если лимит N очень велик.',
    },
  },
  Unnest: {
    category: 'Transform',
    summary: {
      en: 'Expands ARRAY or MAP columns into multiple rows (one output row per element/entry).',
      ru: 'Разворачивает массивы (ARRAY) или словари (MAP) в отдельные строки.',
    },
    watchFor: {
      en: 'Watch Row Amplification (Out/In): huge arrays can multiply row counts by 100x+ and overload downstream joins.',
      ru: 'Следите за Row Amplification (Out/In): большие массивы могут умножить число строк в десятки/сотни раз перед Join или Aggregate.',
    },
  },
  Values: {
    category: 'Source',
    summary: {
      en: 'Produces constant inline rows directly in memory (e.g., VALUES clauses or empty pruned scans).',
      ru: 'Генерирует константные строки прямо в памяти (например, VALUES или пустой результат после отсечения партиций).',
    },
    watchFor: {
      en: 'Negligible cost unless generating huge literal arrays.',
      ru: 'Практически не потребляет ресурсов.',
    },
  },
  Union: {
    category: 'Combine',
    summary: {
      en: 'Concatenates rows from multiple input branches (UNION ALL; UNION DISTINCT adds an Aggregate above).',
      ru: 'Объединяет потоки строк из нескольких веток плана (UNION ALL; при UNION DISTINCT выше добавляется Aggregate).',
    },
    watchFor: {
      en: 'Blocked time here reflects waiting for the slowest input branch.',
      ru: 'Blocked Time здесь показывает ожидание самой медленной ветки.',
    },
  },
  Intersect: {
    category: 'Combine',
    summary: {
      en: 'Outputs rows present in all input branches.',
      ru: 'Оставляет только строки, присутствующие во всех входных ветках.',
    },
    watchFor: {
      en: 'Internally tracks distinct keys across branches — watch Peak Memory.',
      ru: 'Хранит ключи веток в хэш-таблице — следите за Peak Memory.',
    },
  },
  Except: {
    category: 'Combine',
    summary: {
      en: 'Outputs rows from the first input that do not appear in subsequent inputs.',
      ru: 'Выдаёт строки из первого набора, которых нет в последующих наборах.',
    },
    watchFor: {
      en: 'Watch Peak Memory for the hash set tracking excluded rows.',
      ru: 'Следите за Peak Memory хэш-таблицы исключений.',
    },
  },
  MarkDistinct: {
    category: 'Aggregation',
    summary: {
      en: 'Marks the first occurrence of each distinct key with a boolean flag so multiple COUNT(DISTINCT ...) expressions can share one pass.',
      ru: 'Помечает первое вхождение уникального ключа булевым флагом, позволяя вычислить несколько COUNT(DISTINCT ...) за один проход.',
    },
    watchFor: {
      en: 'Maintains a hash table of seen keys; watch Peak Memory and key skew.',
      ru: 'Держит хэш-таблицу ключей в памяти; следите за Peak Memory и перекосом ключей.',
    },
  },
  AssignUniqueId: {
    category: 'Transform',
    summary: {
      en: 'Attaches a globally unique 64-bit ID to every row (typically used for correlated subqueries or row tracking).',
      ru: 'Присваивает каждой строке глобально уникальный 64-битный ID (обычно для коррелированных подзапросов или MERGE).',
    },
    watchFor: {
      en: 'Very lightweight CPU-only operator.',
      ru: 'Очень лёгкий оператор с минимальными затратами.',
    },
  },
  EnforceSingleRow: {
    category: 'Flow Control',
    summary: {
      en: 'Verifies that a scalar subquery produces at most one row at runtime (failing the query if >1 row arrives).',
      ru: 'Проверяет во время выполнения, что скалярный подзапрос вернул не более одной строки (иначе падает с ошибкой).',
    },
    watchFor: {
      en: 'Usually runs on 1 row; errors here indicate non-unique scalar subquery data.',
      ru: 'Обычно обрабатывает 1 строку; ошибка здесь говорит о дублях в скалярном подзапросе.',
    },
  },
  GroupId: {
    category: 'Aggregation',
    summary: {
      en: 'Duplicates input rows for each grouping set in GROUPING SETS, CUBE, or ROLLUP queries.',
      ru: 'Размножает входные строки для каждого набора группировки в запросах с GROUPING SETS, CUBE или ROLLUP.',
    },
    watchFor: {
      en: 'Row Amplification grows linearly with the number of grouping sets.',
      ru: 'Row Amplification растёт пропорционально количеству наборов группировки.',
    },
  },
  Sample: {
    category: 'Flow Control',
    summary: {
      en: 'Randomly samples rows according to TABLESAMPLE BERNOULLI or SYSTEM percentage.',
      ru: 'Случайно отбирает долю строк для TABLESAMPLE.',
    },
    watchFor: {
      en: 'Check whether sampling was pushed down to TableScan or applied after reading all data.',
      ru: 'Проверьте, спустилось ли сэмплирование на уровень TableScan или читаются все данные.',
    },
  },
  TableWriter: {
    category: 'Write / Commit',
    summary: {
      en: 'Encodes and writes output data files (Parquet/ORC) and delete/statistics files for INSERT, CTAS, or MERGE.',
      ru: 'Кодирует и записывает файлы данных (Parquet/ORC) и статистику в хранилище при INSERT, CTAS или MERGE.',
    },
    watchFor: {
      en: 'Watch Peak Memory (Parquet/ORC row-group buffers per open partition!) and Physical Written bytes. Too many open partitions can cause OOM.',
      ru: 'Следите за Peak Memory (буферы Parquet/ORC на каждую открытую партицию!) и объёмом записи; множество мелких партиций часто вызывает OOM.',
    },
  },
  TableCommit: {
    category: 'Write / Commit',
    summary: {
      en: 'Atomically commits written files/snapshots to the catalog metadata (e.g., creating a new Iceberg snapshot) on the coordinator.',
      ru: 'Атомарно фиксирует записанные файлы и метаданные в каталоге (например, создаёт новый snapshot в Iceberg) на координаторе.',
    },
    watchFor: {
      en: 'Runs single-threaded after all writers finish; slow commits indicate metadata/HMS latency or thousands of written files.',
      ru: 'Выполняется в одном потоке после всех writer-ов; задержки связаны с HMS/S3-метаданными или тысячами созданных файлов.',
    },
  },
  TableFinish: {
    category: 'Write / Commit',
    summary: {
      en: 'Finalizes table write metadata and commits the transaction on the coordinator (legacy/alternate name for TableCommit).',
      ru: 'Завершает запись таблицы и коммитит транзакцию в каталоге на координаторе.',
    },
    watchFor: {
      en: 'Long wall time points to catalog commit contention or huge file-list metadata.',
      ru: 'Долгое выполнение указывает на задержки коммита метаданных или большое число файлов.',
    },
  },
  MergeWriter: {
    category: 'Write / Commit',
    summary: {
      en: 'Applies row-level MERGE/UPDATE/DELETE changes, writing new data files and position-delete files.',
      ru: 'Применяет изменения MERGE/UPDATE/DELETE, записывая новые файлы данных и position-delete файлы.',
    },
    watchFor: {
      en: 'Watch Peak Memory and Physical Written bytes, especially when updating partitioned Iceberg tables.',
      ru: 'Следите за Peak Memory и объёмом записи при обновлении партиционированных Iceberg-таблиц.',
    },
  },
  Delete: {
    category: 'Write / Commit',
    summary: {
      en: 'Records row deletions (position/equality deletes or partition drops) for DELETE statements.',
      ru: 'Записывает удаление строк (position/equality deletes) для операций DELETE.',
    },
    watchFor: {
      en: 'If deleting large fractions of a table, writing position deletes can be heavy; consider partition overwrite or compaction.',
      ru: 'При удалении большой доли таблицы запись delete-файлов может быть дорогой.',
    },
  },
  Update: {
    category: 'Write / Commit',
    summary: {
      en: 'Generates updated rows and deletion markers for UPDATE statements.',
      ru: 'Формирует обновлённые строки и маркеры удаления для операций UPDATE.',
    },
    watchFor: {
      en: 'Watch written bytes and join/scan cost feeding the update.',
      ru: 'Контролируйте объём записи и стоимость скана/джойна перед обновлением.',
    },
  },
  Output: {
    category: 'Query Sink',
    summary: {
      en: 'Root node on the coordinator that delivers final query results (or written row counts for INSERT/CTAS) to the client.',
      ru: 'Корневой узел на координаторе, который отдаёт итоговые строки (или счётчик записанных строк для INSERT) клиенту.',
    },
    watchFor: {
      en: 'High Output Blocked Time means the client is reading results slowly.',
      ru: 'Высокий Blocked Time здесь означает, что клиент медленно забирает результаты.',
    },
  },
  Exchange: {
    category: 'Network / Shuffle',
    summary: {
      en: 'Planner boundary representing data exchange across stage tasks (paired with RemoteSource in distributed plans).',
      ru: 'Граница межстейджевого обмена данными в плане (в распределённом плане соединяется через RemoteSource).',
    },
    watchFor: {
      en: 'Check partitioning scheme (HASH vs SINGLE vs ROUND_ROBIN) and total bytes shuffled.',
      ru: 'Проверяйте схему партиционирования (HASH / SINGLE / ROUND_ROBIN) и объём передаваемых данных.',
    },
  },
  StatisticsWriterNode: {
    category: 'Write / Commit',
    summary: {
      en: 'Computes and persists table/column statistics during ANALYZE or write operations.',
      ru: 'Вычисляет и сохраняет статистику таблиц и колонок при ANALYZE или записи.',
    },
    watchFor: {
      en: 'Usually negligible unless collecting NDV across very wide tables.',
      ru: 'Обычно не создаёт нагрузки, кроме таблиц с сотнями колонок.',
    },
  },
};

const RUNTIME_OPERATOR_DOCS: Record<string, LocalizedText> = {
  ExchangeOperator: {
    en: 'Fetches serialized pages over HTTP/FTE from upstream stage output buffers.',
    ru: 'Забирает сериализованные страницы данных по HTTP/FTE из выходных буферов дочернего стейджа.',
  },
  LocalExchangeSourceOperator: {
    en: 'Reads pages from an in-memory local exchange buffer inside the same worker task.',
    ru: 'Читает страницы из локального буфера обмена внутри той же воркер-таски.',
  },
  LocalExchangeSinkOperator: {
    en: 'Pushes pages into an in-memory local exchange buffer partitioned across local drivers.',
    ru: 'Отправляет страницы в локальный буфер обмена, распределяя их по локальным драйверам.',
  },
  HashBuilderOperator: {
    en: 'Builds the in-memory hash table (and optional spilled partitions) for the build side of a Join.',
    ru: 'Строит хэш-таблицу в памяти (или на диске при spill) по данным build side для Join.',
  },
  LookupJoinOperator: {
    en: 'Probes the shared hash table built by HashBuilderOperator with rows from the probe side.',
    ru: 'Ищет совпадения в хэш-таблице (построенной HashBuilderOperator) для каждой строки probe side.',
  },
  LookupOuterOperator: {
    en: 'Emits unmatched build-side rows after probing completes (used in RightJoin / FullJoin).',
    ru: 'Довыдаёт несовпавшие строки из хэш-таблицы после завершения probe-фазы (для RightJoin / FullJoin).',
  },
  DynamicFilterSourceOperator: {
    en: 'Collects min/max/set domain values from passing pages and publishes the Dynamic Filter to the coordinator.',
    ru: 'Собирает значения/диапазоны из проходящих строк и отправляет Dynamic Filter координатору.',
  },
  ScanFilterAndProjectOperator: {
    en: 'Reads connector pages (e.g., Parquet), evaluates WHERE filters, and projects columns in one tight loop.',
    ru: 'Читает страницы из коннектора (Parquet/ORC), сразу применяет WHERE-фильтры и вычисляет колонки.',
  },
  TableScanOperator: {
    en: 'Reads raw pages from a storage connector split without inline filter/projection fusion.',
    ru: 'Читает сырые страницы из сплита коннектора хранилища.',
  },
  FilterAndProjectOperator: {
    en: 'Applies filter predicates and computes column expressions in memory.',
    ru: 'Применяет предикаты фильтрации и вычисляет выражения в памяти.',
  },
  TopNRankingOperator: {
    en: 'Maintains partitioned top-N heaps in memory to compute ROW_NUMBER / RANK / DENSE_RANK <= N.',
    ru: 'Хранит в памяти top-N кучи по каждому ключу партиции для вычисления ROW_NUMBER / RANK <= N.',
  },
  RowNumberOperator: {
    en: 'Tracks per-partition row counters in a hash table to emit sequential row numbers.',
    ru: 'Ведёт счётчики строк по ключам партиций в хэш-таблице для нумерации строк.',
  },
  PartitionedOutputOperator: {
    en: 'Serializes and routes output pages into partitioned buffers for downstream stages (or FTE storage).',
    ru: 'Сериализует и раскладывает выходные страницы по партиционным буферам для следующего стейджа (или FTE).',
  },
  TaskOutputOperator: {
    en: 'Buffers output pages on a task for single-stream consumption by the parent stage.',
    ru: 'Буферизует выходные страницы таски для передачи в родительский стейдж.',
  },
  HashAggregationOperator: {
    en: 'Maintains an in-memory hash table of group keys and aggregate accumulators.',
    ru: 'Поддерживает хэш-таблицу ключей группировки и аккумуляторов агрегатов в памяти.',
  },
  StreamingAggregationOperator: {
    en: 'Computes aggregates in streaming fashion on pre-grouped input without a large hash table.',
    ru: 'Считает агрегаты потоково по уже сгруппированным входам без большой хэш-таблицы.',
  },
  WindowOperator: {
    en: 'Buffers partitions and computes window frames/functions (LAG, LEAD, SUM OVER, etc.).',
    ru: 'Буферизует партиции и вычисляет оконные функции (LAG, LEAD, SUM OVER и т.д.).',
  },
  OrderByOperator: {
    en: 'Collects all rows and performs an in-memory (or spilled) sort.',
    ru: 'Собирает строки и выполняет сортировку в памяти (или со сбросом на диск).',
  },
  TopNOperator: {
    en: 'Maintains a bounded priority queue of the top N rows.',
    ru: 'Держит ограниченную очередь из N лучших строк.',
  },
  LimitOperator: {
    en: 'Counts passing rows and terminates the pipeline once the limit is reached.',
    ru: 'Отсчитывает нужное количество строк и останавливает pipeline по достижении лимита.',
  },
  UnnestOperator: {
    en: 'Expands array/map columns into flat rows.',
    ru: 'Разворачивает массивы/словари в плоские строки.',
  },
  TableWriterOperator: {
    en: 'Writes encoded table pages to storage files and reports file fragments.',
    ru: 'Записывает закодированные страницы таблицы в файлы хранилища.',
  },
  TableCommitOperator: {
    en: 'Commits written table fragments/snapshots to the catalog.',
    ru: 'Коммитит записанные фрагменты/снапшоты в каталог.',
  },
  MarkDistinctOperator: {
    en: 'Marks first occurrences of distinct keys in a hash table.',
    ru: 'Отмечает первые вхождения уникальных ключей в хэш-таблице.',
  },
  MergeOperator: {
    en: 'Merges pre-sorted streams from multiple remote/local sources.',
    ru: 'Сливает заранее отсортированные потоки из нескольких источников.',
  },
  ValuesOperator: {
    en: 'Emits static constant pages.',
    ru: 'Выдаёт статические константные страницы.',
  },
  NestedLoopJoinOperator: {
    en: 'Performs nested-loop join probing for non-equi or cross joins.',
    ru: 'Выполняет переборный Join (для cross join или не-эквивалентных условий).',
  },
  NestedLoopBuildOperator: {
    en: 'Buffers build-side pages in memory for NestedLoopJoinOperator.',
    ru: 'Буферизует страницы build side в памяти для NestedLoopJoinOperator.',
  },
};

function normalizePlanNodeKey(rawName: string): string {
  const stripped = rawName.replace(/\(.*\)$/, '').replace(/Node$/, '').trim();
  const lower = stripped.toLowerCase();
  for (const key of Object.keys(PLAN_NODE_DOCS)) {
    if (key.toLowerCase() === lower) {
      return key;
    }
  }
  return stripped;
}

export function getPlanNodeDoc(name: string): PlanNodeDoc {
  const normalized = normalizePlanNodeKey(name);
  const exact = PLAN_NODE_DOCS[normalized];
  if (exact) {
    return { ...exact, isFallback: false };
  }

  const lower = normalized.toLowerCase();
  if (lower.includes('join')) {
    return {
      category: 'Join',
      isFallback: true,
      summary: {
        en: 'Combines rows from two input branches according to join criteria.',
        ru: 'Объединяет строки из двух входных потоков по условию соединения.',
      },
      watchFor: {
        en: 'Watch Peak Memory on the build side and Row Amplification (Out/In).',
        ru: 'Следите за Peak Memory стороны сборки и Row Amplification (Out/In).',
      },
    };
  }
  if (lower.includes('scan')) {
    return {
      category: 'Storage I/O',
      isFallback: true,
      summary: {
        en: 'Reads table splits or connector data into the execution pipeline.',
        ru: 'Читает данные таблицы или сплиты коннектора в поток выполнения.',
      },
      watchFor: {
        en: 'Watch Physical Input bytes, Physical Read Time, and filter selectivity.',
        ru: 'Следите за объёмом Physical Input, временем чтения и селективностью фильтров.',
      },
    };
  }
  if (lower.includes('exchange') || lower.includes('remote')) {
    return {
      category: 'Shuffle / Exchange',
      isFallback: true,
      summary: {
        en: 'Exchanges and redistributes rows across parallel drivers or stage tasks.',
        ru: 'Перераспределяет поток строк между параллельными драйверами или стейджами.',
      },
      watchFor: {
        en: 'Watch Blocked Time and Network Input volume for shuffle bottlenecks.',
        ru: 'Проверьте Blocked Time и объём Network Input для выявления узких мест shuffle.',
      },
    };
  }
  if (lower.includes('aggregate') || lower.includes('group')) {
    return {
      category: 'Aggregation',
      isFallback: true,
      summary: {
        en: 'Groups rows and evaluates aggregate functions.',
        ru: 'Группирует строки и вычисляет агрегатные функции.',
      },
      watchFor: {
        en: 'Watch Peak Memory, Spill, and key skew across tasks.',
        ru: 'Следите за Peak Memory, Spill и перекосом ключей.',
      },
    };
  }
  if (lower.includes('write') || lower.includes('commit') || lower.includes('delete')) {
    return {
      category: 'Write / Commit',
      isFallback: true,
      summary: {
        en: 'Writes or commits table mutations to the target catalog/storage.',
        ru: 'Записывает или коммитит изменения таблицы в целевой каталог/хранилище.',
      },
      watchFor: {
        en: 'Watch Peak Memory (open writer buffers) and Physical Written bytes.',
        ru: 'Следите за Peak Memory (буферы записи) и объёмом записанных данных.',
      },
    };
  }

  return {
    category: 'Plan Operator',
    isFallback: true,
    summary: {
      en: `Executes the "${name}" plan step on incoming pages before forwarding results upstream.`,
      ru: `Выполняет шаг плана «${name}» над входящими данными перед передачей дальше.`,
    },
    watchFor: {
      en: 'Inspect CPU share, Blocked Time, Peak Memory, and Output/Input row ratio.',
      ru: 'Проверьте долю CPU, Blocked Time, Peak Memory и соотношение Output/Input строк.',
    },
  };
}

export function getRuntimeOperatorDoc(operatorType: string): LocalizedText | null {
  if (RUNTIME_OPERATOR_DOCS[operatorType]) {
    return RUNTIME_OPERATOR_DOCS[operatorType];
  }
  const lower = operatorType.toLowerCase();
  for (const [k, v] of Object.entries(RUNTIME_OPERATOR_DOCS)) {
    if (k.toLowerCase() === lower) {
      return v;
    }
  }
  return null;
}
