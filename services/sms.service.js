// services/sms.service.js
const twilio = require('twilio');

const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

const sendOrderSMS = async (phoneNumber, message) => {
  try {
    const result = await twilioClient.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phoneNumber
    });
    console.log('SMS sent successfully:', result.sid);
    return result;
  } catch (error) {
    console.error('Error sending SMS:', error);
    throw error;
  }
};

const sendOrderConfirmationSMS = async (phoneNumber, orderId, amount) => {
  const message = `Order Confirmed! Order #${orderId}. Amount:  ^b ${amount}. Thank you for shopping with us!`;
  return sendOrderSMS(phoneNumber, message);
};

const sendOrderStatusSMS = async (phoneNumber, orderId, status) => {
  const message = `Order #${orderId} status updated to: ${status.toUpperCase()}. Track your order in the app.`;
  return sendOrderSMS(phoneNumber, message);
};

module.exports = { sendOrderConfirmationSMS, sendOrderStatusSMS };
