class ErrorNegocio extends Error {
  constructor(mensaje, codigoEstado = 400) {
    super(mensaje);
    this.name = 'ErrorNegocio';
    this.codigoEstado = codigoEstado;
  }
}

function solesACentavos(valor) {
  const num = Number(valor);
  if (!Number.isFinite(num)) {
    throw new ErrorNegocio('El monto ingresado no es un número válido.', 400);
  }
  const redondeado = Math.round(num * 100);
  if (Math.abs(num * 100 - redondeado) > 1e-6) {
    throw new ErrorNegocio('El monto solo puede tener hasta 2 decimales.', 400);
  }
  return redondeado;
}

function centavosASoles(centavos) {
  return Math.round(Number(centavos || 0)) / 100;
}

function redondearCuota(valor) {
  return Math.max(1.01, Math.round(Number(valor) * 100) / 100);
}

function calcularPagoCentavos(montoCentavos, cuotaTotal) {
  return Math.round(Number(montoCentavos) * Number(cuotaTotal));
}

function ahoraIso() {
  return new Date().toISOString();
}

module.exports = {
  ErrorNegocio,
  solesACentavos,
  centavosASoles,
  redondearCuota,
  calcularPagoCentavos,
  ahoraIso
};
