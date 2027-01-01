import path from 'node:path';
import initSqlJs, { Database, type SqlJsStatic, type SqlValue } from 'sql.js';

let sqlPromise: Promise<SqlJsStatic> | null = null;

function getSqlJs() {
  if (!sqlPromise) {
    // Resolve the wasm binary from the project's node_modules. The default
    // resolution fails when the route is bundled by Turbopack in dev.
    const distDir = path.join(process.cwd(), 'node_modules', 'sql.js', 'dist');
    sqlPromise = initSqlJs({
      locateFile: (file: string) => path.join(distDir, file),
    });
  }
  return sqlPromise;
}

export const SEED_SQL = `
-- Employees Table
CREATE TABLE employees (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  salary INTEGER NOT NULL,
  department_id INTEGER,
  manager_id INTEGER,
  hire_date TEXT
);

INSERT INTO employees VALUES (1, 'Alice Johnson', 95000, 1, NULL, '2021-03-15');
INSERT INTO employees VALUES (2, 'Bob Smith', 80000, 1, 1, '2021-06-01');
INSERT INTO employees VALUES (3, 'Charlie Brown', 110000, 2, NULL, '2020-01-10');
INSERT INTO employees VALUES (4, 'Diana Prince', 105000, 2, 3, '2021-11-20');
INSERT INTO employees VALUES (5, 'Evan Wright', 72000, 1, 1, '2022-04-12');
INSERT INTO employees VALUES (6, 'Fiona Gallagher', 95000, 3, NULL, '2022-09-01');
INSERT INTO employees VALUES (7, 'George Clark', 88000, 3, 6, '2023-02-15');

-- Departments Table
CREATE TABLE departments (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT
);

INSERT INTO departments VALUES (1, 'Engineering', 'San Francisco');
INSERT INTO departments VALUES (2, 'Product', 'New York');
INSERT INTO departments VALUES (3, 'Marketing', 'London');
INSERT INTO departments VALUES (4, 'Human Resources', 'Austin');

-- Customers Table
CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  country TEXT
);

INSERT INTO customers VALUES (1, 'Acme Corp', 'contact@acme.com', 'USA');
INSERT INTO customers VALUES (2, 'Globex Inc', 'sales@globex.org', 'UK');
INSERT INTO customers VALUES (3, 'Soylent Ltd', 'info@soylent.com', 'Canada');
INSERT INTO customers VALUES (4, 'Initech', 'peter@initech.com', 'USA');
INSERT INTO customers VALUES (5, 'Umbrella Corp', 'security@umbrella.com', 'Germany');

-- Orders Table
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER,
  order_date TEXT,
  amount DECIMAL(10, 2),
  status TEXT
);

INSERT INTO orders VALUES (101, 1, '2024-01-15', 1250.00, 'completed');
INSERT INTO orders VALUES (102, 1, '2024-02-10', 3400.50, 'completed');
INSERT INTO orders VALUES (103, 2, '2024-02-14', 850.00, 'completed');
INSERT INTO orders VALUES (104, 3, '2024-03-01', 4500.00, 'completed');
INSERT INTO orders VALUES (105, 1, '2024-03-22', 2100.00, 'pending');
INSERT INTO orders VALUES (106, 4, '2024-04-05', 920.00, 'cancelled');
`;

export interface SqlExecutionResult {
  columns: string[];
  values: SqlValue[][];
  formattedTable: string;
  rowCount: number;
  isError: boolean;
  error?: string;
}

export function formatAsciiTable(columns: string[], values: SqlValue[][]): string {
  if (!columns.length) return '> Query executed successfully with 0 columns returned.';
  if (!values.length) return `Columns: [${columns.join(', ')}]\n> 0 rows returned.`;

  // Compute column widths
  const colWidths = columns.map((col, idx) => {
    let max = col.length;
    for (const row of values) {
      const cell = String(row[idx] ?? 'NULL');
      if (cell.length > max) max = cell.length;
    }
    return Math.min(Math.max(max, 4), 35);
  });

  const separator = '+' + colWidths.map(w => '-'.repeat(w + 2)).join('+') + '+';
  const header = '| ' + columns.map((col, idx) => col.padEnd(colWidths[idx])).join(' | ') + ' |';

  const rows = values.map(row => {
    return '| ' + row.map((val, idx) => {
      const str = val === null || val === undefined ? 'NULL' : String(val);
      const truncated = str.length > 35 ? str.slice(0, 32) + '...' : str;
      return truncated.padEnd(colWidths[idx]);
    }).join(' | ') + ' |';
  });

  return [
    separator,
    header,
    separator,
    ...rows,
    separator,
    `\n(${values.length} row${values.length === 1 ? '' : 's'} returned)`
  ].join('\n');
}

export async function executeSql(query: string): Promise<SqlExecutionResult> {
  const SQL = await getSqlJs();
  const db: Database = new SQL.Database();

  try {
    // Initialize seed tables
    db.run(SEED_SQL);

    const cleanQuery = query.trim();
    if (!cleanQuery) {
      return {
        columns: [],
        values: [],
        formattedTable: '> Please enter a SQL query.',
        rowCount: 0,
        isError: false,
      };
    }

    const results = db.exec(cleanQuery);

    if (!results || results.length === 0) {
      return {
        columns: [],
        values: [],
        formattedTable: '> Query executed successfully (0 rows affected or no SELECT results).',
        rowCount: 0,
        isError: false,
      };
    }

    const lastResult = results[results.length - 1];
    const columns = lastResult.columns || [];
    const values = lastResult.values || [];
    const formattedTable = formatAsciiTable(columns, values);

    return {
      columns,
      values,
      formattedTable,
      rowCount: values.length,
      isError: false,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      columns: [],
      values: [],
      formattedTable: `SQL Error: ${message}`,
      rowCount: 0,
      isError: true,
      error: message,
    };
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
}
