export const STORE_INFO = {
  name: 'MOJO Pizza - 2X Toppings',
  tagline: 'Double the Toppings. Handcrafted in North Dumdum.',
  address:
    '1 Ground Floor, 8, A/8, Jessore Rd, K.B.Sarani, Shibrenu Apartment, Ward Number 21, Kolkata, North Dumdum, West Bengal 700080, India',
  hours: 'Open Daily, 11:00 AM – 2:00 AM',
  phone: '+918068172526',
  rating: '4.6★',
  reviewCount: '13,194 reviews',
  serviceOptions: ['Delivery', 'On-site services', 'Takeaway', 'Dine-in'],
};

export function formatINR(paise) {
  const rupees = (Number(paise) || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: rupees % 1 === 0 ? 0 : 2,
  }).format(rupees);
}

export const ORDER_STAGES = [
  'Order Received',
  'In Kitchen',
  'Sent to Delivery',
  'Delivered',
];
