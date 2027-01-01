"""Load the two private 2026 workbooks into a UAT SQLite database or emit a private D1 import."""
import argparse
import json
import math
import os
from pathlib import Path
import sqlite3
import sys

from openpyxl import load_workbook

MIGRATION = Path(__file__).resolve().parents[1] / 'cloudflare/migrations/0001_contracts.sql'


def numeric(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) else None


def version(contract):
    return {'CEO': 'CEO_2026', 'BC': 'BOARD_CHAIR_2026'}[contract]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('integrated', type=Path)
    parser.add_argument('standalone', type=Path)
    parser.add_argument('database', type=Path)
    parser.add_argument('--emit-sql', type=Path)
    args = parser.parse_args()
    if os.environ.get('ALLOW_UAT_SEED') != 'true':
        parser.error('Set ALLOW_UAT_SEED=true for the intended UAT database.')
    os.umask(0o077)
    wb = load_workbook(args.integrated, read_only=True, data_only=True)
    standalone = load_workbook(args.standalone, read_only=True, data_only=True)
    db = sqlite3.connect(args.database)
    db.execute('PRAGMA foreign_keys=ON')
    db.executescript(MIGRATION.read_text())
    sql = []
    conflicts = []
    inserted = 0

    def put(table, fields, values, key):
        nonlocal inserted
        columns = fields.split()
        record = dict(zip(columns, values, strict=True))
        keys = key.split()
        existing = db.execute(f"SELECT {','.join(columns)} FROM {table} WHERE " +
                              ' AND '.join(k+'=?' for k in keys), [record[k] for k in keys]).fetchone()
        placeholders = ','.join('?' for _ in columns)
        statement = f"INSERT INTO {table} ({','.join(columns)}) VALUES ({placeholders}) ON CONFLICT({','.join(keys)}) DO NOTHING"
        if args.emit_sql:
            parts = [db.execute('SELECT quote(?)', (v,)).fetchone()[0] for v in values]
            sql.append(statement.replace(placeholders, ','.join(parts), 1)+';')
        if existing:
            if any(str(a) != str(b) and not (numeric(a) is not None and numeric(b) is not None and a == b)
                   for a, b in zip(existing, values)):
                conflicts.append((table, [record[k] for k in keys]))
            return
        db.execute(statement, values)
        inserted += 1

    def issue(key, description, affected):
        put('contract_issue','id description affected',[key,description,affected],'id')

    def rows(sheet):
        return enumerate(list(wb[sheet].values)[4:], 5)

    def source(sheet, n):
        return f'{args.integrated.name} · {sheet} row {n}'

    with db:
        put('contract_cycle','year reporting_quarter',[2026,wb['Settings']['B4'].value],'year')
        register = list(rows('Indicator_Register'))
        if len({r[0] for _,r in register}) != 73:
            raise ValueError('Expected 73 unique 2026 indicators.')
        for n,r in register:
            put('indicator','code name unit owner frequency direction mode',[r[0],r[1],r[4],r[17],r[16],r[6],r[5]],'code')
            put('indicator_framework','code level programme',[r[0],r[2],r[3]],'code')
            put('indicator_plan','code year annual alv quarters source',
                [r[0],2026,numeric(r[10]),numeric(r[11]),json.dumps([numeric(v) for v in r[12:16]]),source('Indicator_Register',n)],'code year')
        section_weights = {}
        mapping = {}
        for n,r in rows('Contract_Map'):
            if r[0] not in ('CEO','BC') or numeric(r[5]) is None:
                continue
            v,ref,sec = version(r[0]),str(r[1]),r[2]
            mapping[v,ref]=r[8]
            section_weights[v,sec]=section_weights.get((v,sec),0)+r[5]
            put('contract_row','version ref code section name weight signed_target target_numeric source',
                [v,ref,r[8],sec,r[4],r[5],str(r[6]) if r[6] is not None else None,numeric(r[7]),source('Contract_Map',n)],'version ref')
            if numeric(r[7]) is not None and numeric(r[9]) is not None and abs(r[7]-r[9])>0.0001*max(abs(r[7]),1):
                issue(f'target/{v}/{ref}',f'{r[8]} signed target {r[7]} differs from register {r[9]}.',v+'|'+ref)
        if [sum(k[0]==v for k in mapping) for v in ('CEO_2026','BOARD_CHAIR_2026')]!=[45,27]:
            raise ValueError('Contract row counts differ from the 2026 baseline.')
        for v in ('CEO_2026','BOARD_CHAIR_2026'):
            total=sum(x for (c,_),x in section_weights.items() if c==v)
            if total!=100:
                detail=', '.join(f'{k} {section_weights.get((v,k),0)} vs {expected}' for k,expected in [('A1',30),('A2',20),('B',20),('C',25),('D',5)] if section_weights.get((v,k),0)!=expected)
                issue('weights/'+v,f'Contract weights total {total} vs 100 points. {detail}.',v)
        for n,r in rows('Quarterly_Return'):
            for q,val in enumerate(r[5:9],1):
                # The Q3 update has a latest-quarter evidence column, not four quarter-specific attachments.
                evidence=([str(r[11])] if q==3 and r[11] else [])
                if r[15+q]: evidence.append(str(r[15+q]))
                put('indicator_return','code year quarter actual evidence verification assessment source',
                    [r[0],2026,q,numeric(val),json.dumps(evidence,ensure_ascii=False),
                     {'Y':'Verified','N':'Returned'}.get(r[12],'Pending') if q==3 else 'Pending',
                     r[20] if q==3 else None,source('Quarterly_Return',n)],'code year quarter')
        integrated={}
        for n,r in rows('Ratings_Log'):
            v,ref,per=version(r[1]),str(r[3]),r[2]
            integrated[v,ref,per]=r[12]
            put('contract_rating','version ref period history self consultant agreed source',
                [v,ref,per,'Integrated',r[9],r[10],r[11],source('Ratings_Log',n)],'version ref period history')
        for per in ('Q1','Q2','Q3','Q4'):
            sheet=standalone[f'CEO {per} 2026']
            for n,r in enumerate(sheet.values,1):
                if not isinstance(r[0],int):continue
                ref=str(r[0])
                if ('CEO_2026',ref) not in mapping:raise ValueError(f'Unknown standalone KPI {ref}')
                put('contract_rating','version ref period history self consultant agreed source',
                    ['CEO_2026',ref,per,'Standalone',r[9],r[10],r[11],f'{args.standalone.name} · {sheet.title} row {n}'],'version ref period history')
                other=integrated['CEO_2026',ref,per]
                if numeric(r[11]) is not None and other is not None and r[11]!=other:
                    issue(f'ratings/CEO_2026/{per}/{ref}',f'{per} KPI {ref}: standalone agreed {r[11]}, integrated effective {other}.','CEO_2026|'+ref)
    if args.emit_sql:
        with args.emit_sql.open('x') as output:
            output.write('\n'.join(sql)+'\n')
    print(json.dumps({'inserted':inserted,'preserved_conflicts':conflicts}))
    db.close()


if __name__ == '__main__':
    main()
