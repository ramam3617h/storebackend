// services/whatsapp.service.js
const twilio = require('twilio');

const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

const sendWhatsAppMessage = async (phoneNumber, message) => {
  try {
    const result = await twilioClient.messages.create({
      body: message,
      from: `whatsapp:${process.env.TWILIO_WHATSAPP_NUMBER}`,
      to: `whatsapp:${phoneNumber}`
    });
 console.log('WhatsApp message sent:', result.sid);
    return result;
  } catch (error) {
    console.error('Error sending WhatsApp:', error);
    throw error;
  }
 };

const sendOrderConfirmationWhatsApp = async (phoneNumber, orderDetails) => {
  const items = orderDetails.items.map(item =>
    ` (  ${item.name} (x${item.quantity}) -  ^b ${item.price}`
  ).join('\n');

/* const itemsList = order.items.map(item =>
      ` ^`  ${item.name} x ${item.quantity} -  ^b ${item.price}`
    ).join('\n');
*/
  const message = `
 ^=^n^i *Order Confirmed!*

*Order ID:* #${orderDetails.orderId}
*Total Amount:*  ^b ${orderDetails.totalAmount}
*Status:* ${orderDetails.status}

*Items:*
${items}

Thank you for shopping with ShopHub!  ^=^{^m  ^o
  `.trim();

  return sendWhatsAppMessage(phoneNumber, message);
};

const sendOrderStatusWhatsApp = async (phoneNumber, orderId, status, deliveryPerson) => {
  let message = `
 ^=^s  *Order Status Update*

*Order ID:* #${orderId}
*Status:* ${status.toUpperCase()}
  `.trim();

  if (deliveryPerson) {
    message += `\n*Delivery Person:* ${deliveryPerson}`;
  }

  message += '\n\nTrack your order in the app.';

  return sendWhatsAppMessage(phoneNumber, message);
};

module.exports = { sendOrderConfirmationWhatsApp, sendOrderStatusWhatsApp };
