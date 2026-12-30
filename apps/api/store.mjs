import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'

export function openStore(file) {
  const db = new DatabaseSync(file)
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
  const statements = new Map()
  function statement(sql) {
    if (!statements.has(sql)) statements.set(sql,db.prepare(sql))
    return statements.get(sql)
  }
  return {
    one:(sql,...args)=>statement(sql).get(...args),
    write:(sql,...args)=>statement(sql).run(...args),
    transaction(fn) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result=fn()
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close:()=>db.close()
  }
}
