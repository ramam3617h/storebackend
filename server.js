// server.js - Backend Server with MySQL
const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
require('dotenv').config();

// Import services
const { createOrder: createRazorpayOrder, verifyPayment } = require('./services/razorpay.service');
const { sendOrderConfirmationEmail, sendOrderStatusEmail } = require('./services/email.service');
const { sendOrderConfirmationSMS, sendOrderStatusSMS } = require('./services/sms.service');
const { sendOrderConfirmationWhatsApp, sendOrderStatusWhatsApp } = require('./services/whatsapp.service');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// MySQL Connection Pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'ecommerce_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Database Schema Setup
async function initializeDatabase() {
  const connection = await pool.getConnection();
  try {
    // Users Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        name VARCHAR(255) NOT NULL,
        role ENUM('customer', 'admin', 'delivery') DEFAULT 'customer',
        phone VARCHAR(20),
        address TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Categories Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        icon VARCHAR(10),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Products Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS products (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        price DECIMAL(10, 2) NOT NULL,
        category_id INT,
        image VARCHAR(10),
        rating DECIMAL(2, 1) DEFAULT 0,
        stock INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES categories(id)
      )
    `);

    // Orders Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        total_amount DECIMAL(10, 2) NOT NULL,
        status ENUM('pending', 'processing', 'shipped', 'delivered', 'cancelled') DEFAULT 'pending',
        shipping_address TEXT NOT NULL,
        delivery_person_id INT,
        payment_id VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (delivery_person_id) REFERENCES users(id)
      )
    `);

    // Order Items Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        product_id INT NOT NULL,
        quantity INT NOT NULL,
        price DECIMAL(10, 2) NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id)
      )
    `);

    // Wishlist Table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS wishlist (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        product_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (product_id) REFERENCES products(id),
        UNIQUE KEY unique_wishlist (user_id, product_id)
      )
    `);

    console.log('Database initialized successfully');
  } finally {
    connection.release();
  }
}

// Middleware - Authentication
const authenticateToken = (req, res, next) => {
  const token = req.headers['authorization']?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Access denied' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
};

// Middleware - Role Check
const checkRole = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
};

// ============= AUTH ROUTES =============

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name, role = 'customer', phone, address } = req.body;
    
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const [result] = await pool.query(
      'INSERT INTO users (email, password, name, role, phone, address) VALUES (?, ?, ?, ?, ?, ?)',
      [email, hashedPassword, name, role, phone, address]
    );

    res.status(201).json({ message: 'User registered successfully', userId: result.insertId });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Email already exists' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    
    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = users[0];
    const validPassword = await bcrypt.compare(password, user.password);

    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        phone: user.phone,
        address: user.address
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Current User
app.get('/api/auth/me', authenticateToken, async (req, res) => {
  try {
    const [users] = await pool.query(
      'SELECT id, email, name, role, phone, address FROM users WHERE id = ?',
      [req.user.id]
    );
    
    if (users.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(users[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============= CATEGORY ROUTES =============

// Get All Categories
app.get('/api/categories', async (req, res) => {
  try {
    const [categories] = await pool.query('SELECT * FROM categories');
    res.json(categories);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create Category (Admin only)
app.post('/api/categories', authenticateToken, checkRole('admin'), async (req, res) => {
  try {
    const { name, icon } = req.body;
    const [result] = await pool.query(
      'INSERT INTO categories (name, icon) VALUES (?, ?)',
      [name, icon]
    );
    res.status(201).json({ id: result.insertId, name, icon });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============= PRODUCT ROUTES =============

// Get All Products
app.get('/api/products', async (req, res) => {
  try {
    const { category, search } = req.query;
    let query = 'SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE 1=1';
    const params = [];

    if (category && category !== 'all') {
      query += ' AND c.name = ?';
      params.push(category);
    }

    if (search) {
      query += ' AND p.name LIKE ?';
      params.push(`%${search}%`);
    }

    const [products] = await pool.query(query, params);
    res.json(products);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Single Product
app.get('/api/products/:id', async (req, res) => {
  try {
    const [products] = await pool.query(
      'SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?',
      [req.params.id]
    );
    
    if (products.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(products[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create Product (Admin only)
app.post('/api/products', authenticateToken, checkRole('admin'), async (req, res) => {
  try {
    const { name, description, price, category_id, image, rating, stock } = req.body;
    
    const [result] = await pool.query(
      'INSERT INTO products (name, description, price, category_id, image, rating, stock) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name, description, price, category_id, image, rating || 0, stock || 0]
    );

    res.status(201).json({ id: result.insertId, ...req.body });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update Product (Admin only)
app.put('/api/products/:id', authenticateToken, checkRole('admin'), async (req, res) => {
  try {
    const { name, description, price, category_id, image, rating, stock } = req.body;
    
    await pool.query(
      'UPDATE products SET name = ?, description = ?, price = ?, category_id = ?, image = ?, rating = ?, stock = ? WHERE id = ?',
      [name, description, price, category_id, image, rating, stock, req.params.id]
    );

    res.json({ message: 'Product updated successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete Product (Admin only)
app.delete('/api/products/:id', authenticateToken, checkRole('admin'), async (req, res) => {
  try {
    await pool.query('DELETE FROM products WHERE id = ?', [req.params.id]);
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============= PAYMENT ROUTES =============

// Create Razorpay Order
app.post('/api/payment/create-order', authenticateToken, async (req, res) => {
  try {
    const { amount } = req.body;
    const order = await createRazorpayOrder(amount);
    res.json(order);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Verify Payment and Create Order
app.post('/api/payment/verify', authenticateToken, checkRole('customer'), async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { 
      razorpay_order_id, 
      razorpay_payment_id, 
      razorpay_signature,
      items, 
      shipping_address 
    } = req.body;

    // Verify payment signature
    const isValid = verifyPayment(razorpay_order_id, razorpay_payment_id, razorpay_signature);
    
    if (!isValid) {
      await connection.rollback();
      return res.status(400).json({ error: 'Invalid payment signature' });
    }

    const total_amount = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    // Create order
    const [orderResult] = await connection.query(
      'INSERT INTO orders (user_id, total_amount, shipping_address, status, payment_id) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, total_amount, shipping_address, 'pending', razorpay_payment_id]
    );

    const orderId = orderResult.insertId;

    // Insert order items
    for (const item of items) {
      await connection.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
        [orderId, item.id, item.quantity, item.price]
      );

      // Update stock
      await connection.query(
        'UPDATE products SET stock = stock - ? WHERE id = ?',
        [item.quantity, item.id]
      );
    }

    await connection.commit();

    // Get user details
    const [users] = await connection.query(
      'SELECT email, phone, name FROM users WHERE id = ?',
      [req.user.id]
    );
    const user = users[0];

    // Send notifications
    const orderDetails = {
      orderId,
      totalAmount: total_amount.toFixed(2),
      status: 'pending',
      paymentId: razorpay_payment_id,
      items: items.map(item => ({
        name: item.name,
        quantity: item.quantity,
        price: item.price.toFixed(2)
      }))
    };

    // Send Email
    try {
      await sendOrderConfirmationEmail(user.email, orderDetails);
    } catch (error) {
      console.error('Email notification failed:', error);
    }

    // Send SMS
    if (user.phone) {
      try {
        await sendOrderConfirmationSMS(user.phone, orderId, total_amount.toFixed(2));
      } catch (error) {
        console.error('SMS notification failed:', error);
      }
    }

    // Send WhatsApp
    if (user.phone) {
      try {
        await sendOrderConfirmationWhatsApp(user.phone, orderDetails);
      } catch (error) {
        console.error('WhatsApp notification failed:', error);
      }
    }

    res.status(201).json({ 
      message: 'Order placed successfully', 
      orderId,
      paymentId: razorpay_payment_id 
    });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ error: error.message });
  } finally {
    connection.release();
  }
});

// Get Razorpay Key
app.get('/api/payment/key', (req, res) => {
  res.json({ key: process.env.RAZORPAY_KEY_ID });
});

// ============= ORDER ROUTES =============

// Create Order (Customer only)
app.post('/api/orders', authenticateToken, checkRole('customer'), async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const { items, shipping_address } = req.body;
    const total_amount = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    const [orderResult] = await connection.query(
      'INSERT INTO orders (user_id, total_amount, shipping_address, status) VALUES (?, ?, ?, ?)',
      [req.user.id, total_amount, shipping_address, 'pending']
    );

    const orderId = orderResult.insertId;

    for (const item of items) {
      await connection.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
        [orderId, item.id, item.quantity, item.price]
      );

      await connection.query(
        'UPDATE products SET stock = stock - ? WHERE id = ?',
        [item.quantity, item.id]
      );
    }

    await connection.commit();
    res.status(201).json({ message: 'Order placed successfully', orderId });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ error: error.message });
  } finally {
    connection.release();
  }
});

// Get User Orders (Customer)
app.get('/api/orders', authenticateToken, checkRole('customer'), async (req, res) => {
  try {
    const [orders] = await pool.query(
      `SELECT o.*, u.name as delivery_person_name 
       FROM orders o 
       LEFT JOIN users u ON o.delivery_person_id = u.id 
       WHERE o.user_id = ? 
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );

    for (let order of orders) {
      const [items] = await pool.query(
        `SELECT oi.*, p.name, p.image 
         FROM order_items oi 
         JOIN products p ON oi.product_id = p.id 
         WHERE oi.order_id = ?`,
        [order.id]
      );
      order.items = items;
    }

    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get All Orders (Admin)
app.get('/api/admin/orders', authenticateToken, checkRole('admin'), async (req, res) => {
  try {
    const [orders] = await pool.query(
      `SELECT o.*, u.name as customer_name, u.email as customer_email, 
              d.name as delivery_person_name 
       FROM orders o 
       JOIN users u ON o.user_id = u.id 
       LEFT JOIN users d ON o.delivery_person_id = d.id 
       ORDER BY o.created_at DESC`
    );

    for (let order of orders) {
      const [items] = await pool.query(
        `SELECT oi.*, p.name, p.image 
         FROM order_items oi 
         JOIN products p ON oi.product_id = p.id 
         WHERE oi.order_id = ?`,
        [order.id]
      );
      order.items = items;
    }

    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Assign Delivery Person (Admin)
app.put('/api/admin/orders/:id/assign', authenticateToken, checkRole('admin'), async (req, res) => {
  try {
    const { delivery_person_id } = req.body;
    
    await pool.query(
      'UPDATE orders SET delivery_person_id = ?, status = ? WHERE id = ?',
      [delivery_person_id, 'processing', req.params.id]
    );

    res.json({ message: 'Delivery person assigned successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Delivery Orders (Delivery Person)
app.get('/api/delivery/orders', authenticateToken, checkRole('delivery'), async (req, res) => {
  try {
    const [orders] = await pool.query(
      `SELECT o.*, u.name as customer_name, u.phone as customer_phone 
       FROM orders o 
       JOIN users u ON o.user_id = u.id 
       WHERE o.delivery_person_id = ? 
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );

    for (let order of orders) {
      const [items] = await pool.query(
        `SELECT oi.*, p.name, p.image 
         FROM order_items oi 
         JOIN products p ON oi.product_id = p.id 
         WHERE oi.order_id = ?`,
        [order.id]
      );
      order.items = items;
    }

    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update Order Status (Delivery Person)
app.put('/api/delivery/orders/:id/status', authenticateToken, checkRole('delivery'), async (req, res) => {
  try {
    const { status } = req.body;
    
    await pool.query(
      'UPDATE orders SET status = ? WHERE id = ? AND delivery_person_id = ?',
      [status, req.params.id, req.user.id]
    );

    // Get order and user details for notifications
    const [orders] = await pool.query(
      `SELECT o.*, u.email, u.phone, d.name as delivery_person_name 
       FROM orders o 
       JOIN users u ON o.user_id = u.id 
       LEFT JOIN users d ON o.delivery_person_id = d.id 
       WHERE o.id = ?`,
      [req.params.id]
    );

    if (orders.length > 0) {
      const order = orders[0];
      
      // Send notifications
      const orderDetails = {
        orderId: order.id,
        status: status,
        deliveryPerson: order.delivery_person_name
      };

      // Email notification
      try {
        await sendOrderStatusEmail(order.email, orderDetails, status);
      } catch (error) {
        console.error('Email notification failed:', error);
      }

      // SMS notification
      if (order.phone) {
        try {
          await sendOrderStatusSMS(order.phone, order.id, status);
        } catch (error) {
          console.error('SMS notification failed:', error);
        }
      }

      // WhatsApp notification
      if (order.phone) {
        try {
          await sendOrderStatusWhatsApp(order.phone, order.id, status, order.delivery_person_name);
        } catch (error) {
          console.error('WhatsApp notification failed:', error);
        }
      }
    }

    res.json({ message: 'Order status updated successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ============= WISHLIST ROUTES =============

// Get User Wishlist
app.get('/api/wishlist', authenticateToken, async (req, res) => {
  try {
    const [items] = await pool.query(
      `SELECT p.* FROM wishlist w 
       JOIN products p ON w.product_id = p.id 
       WHERE w.user_id = ?`,
      [req.user.id]
    );
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add to Wishlist
app.post('/api/wishlist', authenticateToken, async (req, res) => {
  try {
    const { product_id } = req.body;
    await pool.query(
      'INSERT INTO wishlist (user_id, product_id) VALUES (?, ?)',
      [req.user.id, product_id]
    );
    res.status(201).json({ message: 'Added to wishlist' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ error: 'Already in wishlist' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Remove from Wishlist
app.delete('/api/wishlist/:productId', authenticateToken, async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM wishlist WHERE user_id = ? AND product_id = ?',
      [req.user.id, req.params.productId]
    );
    res.json({ message: 'Removed from wishlist' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get Delivery Personnel (Admin)
app.get('/api/admin/delivery-personnel', authenticateToken, checkRole('admin'), async (req, res) => {
  try {
    const [personnel] = await pool.query(
      'SELECT id, name, email, phone FROM users WHERE role = ?',
      ['delivery']
    );
    res.json(personnel);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Initialize database and start server
initializeDatabase().then(() => {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}).catch(err => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});

module.exports = app;
