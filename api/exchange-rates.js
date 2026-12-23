module.exports = async (req, res) => {
  // Proxy de servidor para Frankfurter API - evita problemas de CORS en el navegador
  try {
    const response = await fetch('https://api.frankfurter.app/v1/latest?base=COP&symbols=USD,EUR,MXN');
    const data = await response.json();
    res.status(200).json(data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch exchange rates' });
  }
};
