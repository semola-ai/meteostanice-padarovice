// Klimatické normály (dříve MySQL tabulky temperature_normals a precipitation_normals; malé a neměnné).
// month 1–12 = měsíc, month 0 = rok. Teploty ve °C (v MySQL DECIMAL(4,1)), srážky v mm (v MySQL INT).
const radky = (pole) => Object.fromEntries(pole.map(([m, a, b, c]) => [m, { normal19812010: a, normal19611990: b, normal19912020: c }]));

// [month, normal19812010, normal19611990, normal19912020]
export const TEPLOTNI = radky([
  [0, 7.4, 6.4, 7.7],
  [1, -2.2, -3.3, -1.7],
  [2, -1.3, -1.9, -0.8],
  [3, 2.2, 1.4, 2.4],
  [4, 7.1, 5.8, 7.6],
  [5, 12.4, 11.1, 12.3],
  [6, 15.1, 14.3, 15.6],
  [7, 17.1, 15.7, 17.4],
  [8, 16.4, 15.2, 16.9],
  [9, 12.2, 11.6, 12.3],
  [10, 7.7, 7.3, 7.8],
  [11, 2.7, 2.1, 3.3],
  [12, -1.1, -1.6, -0.5],
]);

export const SRAZKOVE = radky([
  [0, 893, 860, 850],
  [1, 74, 69, 72],
  [2, 60, 54, 57],
  [3, 68, 56, 63],
  [4, 50, 56, 41],
  [5, 70, 79, 70],
  [6, 83, 83, 87],
  [7, 100, 89, 99],
  [8, 99, 89, 91],
  [9, 71, 66, 68],
  [10, 60, 61, 63],
  [11, 74, 71, 65],
  [12, 81, 84, 73],
]);
