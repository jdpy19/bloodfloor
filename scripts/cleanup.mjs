import {blood,text} from '../domain/blood.js';
import {resolve} from 'node:path';
import {lstatSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';

// SI-12. An upload may become referenced after a day in a draft. Retain
// young uploads and every reference in every saved revision. Legacy blobs
// with no trusted upload time are outside this automated deletion policy.
const minimumAgeDays=blood().retention_days();
function cleanup(filename,apply){
  if(!lstatSync(filename).isFile())throw Error('Invalid source');
  const db=new DatabaseSync(filename,{timeout:5000});
  try{
    db.exec(`
      PRAGMA trusted_schema=OFF;
      PRAGMA secure_delete=ON;
      PRAGMA temp_store=MEMORY;
      BEGIN IMMEDIATE;
      CREATE TEMP TABLE candidates (key TEXT PRIMARY KEY, bytes INTEGER NOT NULL);
    `);
    db.prepare(`
      INSERT INTO candidates
      SELECT key,length(body) FROM files
      WHERE json_type(metadata,'$.uploadedAt')='integer'
      AND json_extract(metadata,'$.uploadedAt') BETWEEN 1 AND ?
    `).run(blood().retention_cutoff(Date.now()));
    // Retain any exact string match, even in an unfamiliar schema. Do not
    // trust a project list or just the latest revision. An unreadable JSON
    // value makes this entire operation fail before any deletion.
    db.exec(`
      DELETE FROM candidates WHERE key IN (
        SELECT r.owner||'/'||j.atom FROM revisions AS r,json_tree(r.data) AS j
        WHERE j.type='text' AND length(j.atom)=36
      )
    `);
    const stats=db.prepare('SELECT count(*) AS candidates,coalesce(sum(bytes),0) AS candidateBytes FROM candidates').get();
    const removed=apply?db.prepare('DELETE FROM files WHERE key IN (SELECT key FROM candidates)').run().changes:0;
    db.exec('COMMIT');
    return {apply,minimumAgeDays,...stats,removed};
  }finally{
    // Closing without COMMIT rolls back after any error.
    db.close();
  }
}

const args=process.argv.slice(2);
const action=text(args[0],(p,n)=>blood().retention_command(true,args.length,p,n,true));
if(!action){
  console.error('Usage: npm run cleanup [-- --apply]');
  process.exitCode=2;
}else{
  try{
    const file=resolve(process.env.BLOODFLOOR_DATA??'.data','studio.sqlite');
    console.log(JSON.stringify(cleanup(file,action===4)));
  }catch{
    console.error('Cleanup failed. Check the database, its integrity, the storage path and write access.');
    process.exitCode=1;
  }
}
