import { randomBytes } from 'node:crypto';
export async function testFamily(client, base) {
 const http=client.request||client;
 const suffix=randomBytes(6).toString('hex');
 const credentials={name:'Người kiểm thử',email:`test-${suffix}@example.test`,password:'Test-only-Password-123',familyName:`Gia đình kiểm thử ${suffix}`};
 const response=await http.post(base+'/api/register',{data:credentials});
 if(response.status()!==201)throw new Error('Cannot create isolated test family: '+await response.text());
 return {...await response.json(),credentials};
}
