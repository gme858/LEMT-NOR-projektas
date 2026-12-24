/* DEMO juosta. Rodoma tik tada, kai config.js įrašyta demo: true. */
if (window.EMT_CONFIG?.demo) {
  const b = document.createElement('div');
  b.className = 'demo';
  b.innerHTML = '<strong>DEMO</strong> <span>Duomenys pramanyti, tikrų čia neveskite.</span>';
  document.body.prepend(b);
  document.title = 'DEMO – ' + document.title;
}
