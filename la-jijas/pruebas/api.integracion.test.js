const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

process.env.ENTORNO = 'pruebas';

const { crearAdaptador, establecerBd } = require('../src/bd/adaptador');
const { ejecutarSemilla } = require('../src/bd/semilla');
const { crearAplicacion } = require('../src/aplicacion');
const entorno = require('../src/configuracion/entorno');

function peticion(puerto, metodo, ruta, { cuerpo, cookie } = {}) {
  return new Promise((resolve, reject) => {
    const datos = cuerpo ? JSON.stringify(cuerpo) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port: puerto,
      path: ruta,
      method: metodo,
      headers: {
        ...(datos ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(datos) } : {}),
        ...(cookie ? { Cookie: cookie } : {})
      }
    }, res => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        const setCookie = res.headers['set-cookie'];
        const nuevaCookie = Array.isArray(setCookie) && setCookie[0] ? setCookie[0].split(';')[0] : cookie;
        let json = null;
        try { json = JSON.parse(raw); } catch { /* texto */ }
        resolve({ estado: res.statusCode, json, cookie: nuevaCookie });
      });
    });
    req.on('error', reject);
    if (datos) req.write(datos);
    req.end();
  });
}

test('flujo HTTP completo: admin crea partido -> usuario se registra, apuesta -> admin carga resultado -> usuario cobra', async () => {
  const bd = crearAdaptador({ motor: 'sqlite', sqliteRuta: ':memory:' });
  establecerBd(bd);
  await ejecutarSemilla(bd);

  const app = crearAplicacion();
  const servidor = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const puerto = servidor.address().port;

  try {
    // 1. Admin inicia sesión
    const loginAdmin = await peticion(puerto, 'POST', '/api/autenticacion/iniciar-sesion', {
      cuerpo: {
        identificador: entorno.adminInicial.usuario,
        clave: entorno.adminInicial.clave
      }
    });
    assert.equal(loginAdmin.estado, 200);
    assert.equal(loginAdmin.json.usuario.rol, 'admin');

    // 2. Admin crea partido
    const crearP = await peticion(puerto, 'POST', '/api/admin/partidos', {
      cookie: loginAdmin.cookie,
      cuerpo: {
        equipoLocal: 'Universitario',
        equipoVisitante: 'Alianza',
        fechaInicio: new Date(Date.now() + 7200 * 1000).toISOString(),
        favoritismo: 'local'
      }
    });
    assert.equal(crearP.estado, 201);
    const partido = crearP.json.partido;

    // 3. Usuario normal se registra
    const regUser = await peticion(puerto, 'POST', '/api/autenticacion/registro', {
      cuerpo: {
        nombreUsuario: 'hincha_crema',
        correo: 'hincha@test.local',
        clave: 'MiClaveSegura1'
      }
    });
    assert.equal(regUser.estado, 201);
    assert.equal(regUser.json.usuario.rol, 'usuario');
    assert.equal(regUser.json.usuario.saldoSoles, 1000);

    // 4. Usuario normal NO puede acceder a /api/admin
    const intentoAdmin = await peticion(puerto, 'GET', '/api/admin/resumen', { cookie: regUser.cookie });
    assert.equal(intentoAdmin.estado, 403);

    // 5. Usuario apuesta por victoria local
    const selLocal = partido.mercados.find(m => m.claveMercado === 'x12').selecciones.find(s => s.claveSeleccion === 'x12:1');
    const apuesta = await peticion(puerto, 'POST', '/api/apuestas', {
      cookie: regUser.cookie,
      cuerpo: { montoSoles: 50, seleccionIds: [selLocal.id] }
    });
    assert.equal(apuesta.estado, 201);
    assert.equal(apuesta.json.saldoSoles, 950);

    // 6. Admin carga resultado real (2-0)
    const liq = await peticion(puerto, 'POST', `/api/admin/partidos/${partido.id}/resultado`, {
      cookie: loginAdmin.cookie,
      cuerpo: {
        gh: 2, ga: 0, fhh: 1, fha: 0,
        ch: 6, ca: 2, fhch: 3, fhca: 1,
        yh: 1, ya: 2, fhyh: 0, fhya: 1,
        sh: 6, sa: 2
      }
    });
    assert.equal(liq.estado, 200);
    assert.equal(liq.json.apuestasLiquidadas, 1);

    // 7. Usuario verifica su saldo actualizado y su billetera
    const yo = await peticion(puerto, 'GET', '/api/autenticacion/yo', { cookie: regUser.cookie });
    assert.ok(yo.json.usuario.saldoSoles > 950);
  } finally {
    await new Promise(resolve => servidor.close(resolve));
    await bd.cerrar();
  }
});
