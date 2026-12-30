/**
 * Convert numeric currency values into formal Sri Lankan Rupees in words.
 * Example: 240000 -> "Two Hundred Forty Thousand Sri Lankan Rupees Only"
 * Example: 185250.50 -> "One Hundred Eighty Five Thousand Two Hundred Fifty and Cents Fifty Sri Lankan Rupees Only"
 */
export function numberToWordsLKR(amount: number): string {
  if (isNaN(amount) || amount === 0) return "Zero Sri Lankan Rupees Only";

  const ones = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen"
  ];
  const tens = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"
  ];

  function convertHundreds(n: number): string {
    let str = "";
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + " Hundred ";
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + (n % 10 !== 0 ? " " + ones[n % 10] : "");
    } else if (n > 0) {
      str += ones[n];
    }
    return str.trim();
  }

  const intPart = Math.floor(Math.abs(amount));
  const centsPart = Math.round((Math.abs(amount) - intPart) * 100);

  if (intPart === 0 && centsPart === 0) return "Zero Sri Lankan Rupees Only";

  let words = "";
  let n = intPart;

  if (n >= 10000000) {
    words += convertHundreds(Math.floor(n / 10000000)) + " Crore ";
    n %= 10000000;
  }
  if (n >= 100000) {
    words += convertHundreds(Math.floor(n / 100000)) + " Lakh ";
    n %= 100000;
  }
  if (n >= 1000) {
    words += convertHundreds(Math.floor(n / 1000)) + " Thousand ";
    n %= 1000;
  }
  if (n > 0) {
    words += convertHundreds(n);
  }

  words = words.trim();

  let result = words + " Sri Lankan Rupees";

  if (centsPart > 0) {
    result += " and Cents " + convertHundreds(centsPart);
  }

  return result + " Only";
}
