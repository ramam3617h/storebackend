# E-Commerce Full-Stack Application Setup Guide

## 🎯 Features

### Three User Roles:
- **Customer**: Browse products, add to cart, wishlist, place orders
- **Admin**: Manage products (CRUD), view all orders, assign delivery personnel
- **Delivery**: View assigned orders, update delivery status

---

## 📋 Prerequisites

- Node.js (v14 or higher)
- MySQL Server (v5.7 or higher)
- npm or yarn

---

## 🚀 Backend Setup

### 1. Create Backend Directory
```bash
mkdir ecommerce-backend
cd ecommerce-backend
```

### 2. Initialize Node Project
```bash
npm init -y
```

### 3. Install Dependencies
```bash
npm install express mysql2 bcrypt jsonwebtoken cors dotenv
npm install --save-dev nodemon
```

### 4. Create Files
Create the following files:
- `server.js` (copy from Backend artifact)
- `package.json` (copy from Backend package.json artifact)
- `.env` (create with your MySQL credentials)

### 5. Configure .env File
```env
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=ecommerce_db
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
PORT=5000
```

### 6. Setup MySQL Database
```bash
mysql -u root -p
```

```sql
CREATE DATABASE ecommerce_db;
USE ecommerce_db;
```

The tables will be created automatically when you start the server.

### 7. Start Backend Server
```bash
npm run dev
```

The server will run on `http://localhost:5000`

---

## 🎨 Frontend Setup

### 1. Create React App
```bash
npx create-react-app ecommerce-frontend
cd ecommerce-frontend
```

### 2. Install Dependencies
```bash
npm install lucide-react
```

### 3. Replace App.js
Copy the entire frontend React code from the artifact and replace `src/App.js`

### 4. Update API URL (if needed)
In `App.js`, update the API_URL if your backend runs on a different port:
```javascript
const API_URL = 'http://localhost:5000/api';
```

### 5. Start Frontend
```bash
npm start
```

The app will run on `http://localhost:3000`

---

## 📝 Initial Data Setup

### Insert Sample Categories
```sql
USE ecommerce_db;

INSERT INTO categories (name, icon) VALUES 
('Electronics', '💻'),
('Clothing', '👕'),
('Home & Garden', '🏠'),
('Sports', '⚽'),
('Books', '📚');
```

### Insert Sample Products
```sql
INSERT INTO products (name, description, price, category_id, image, rating, stock) VALUES 
('Wireless Headphones', 'Premium noise-canceling headphones', 89.99, 1, '🎧', 4.5, 45),
('Smart Watch', 'Fitness tracking smartwatch', 249.99, 1, '⌚', 4.7, 30),
('Cotton T-Shirt', 'Comfortable cotton blend', 24.99, 2, '👕', 4.3, 100),
('Running Shoes', 'Professional running shoes', 119.99, 4, '👟', 4.6, 60),
('Coffee Maker', 'Programmable coffee maker', 79.99, 3, '☕', 4.4, 25),
('Yoga Mat', 'Non-slip yoga mat', 34.99, 4, '🧘', 4.5, 80),
('Desk Lamp', 'LED desk lamp with dimmer', 44.99, 3, '💡', 4.2, 40),
('Fiction Novel', 'Bestselling fiction', 14.99, 5, '📖', 4.8, 150);
```

### Create Test Users
```sql
-- Customer (password: customer123)
INSERT INTO users (email, password, name, role, phone, address) VALUES 
('customer@test.com', '$2y$10$w8QDU.b16.WFuh2CRng4PeUdTcnZ.iAiYj.C5WlmKczqQhRYW8yde', 'John Customer', 'customer', '1234567890', '123 Main St');

-- Admin (password: admin123)
INSERT INTO users (email, password, name, role) VALUES 
('admin@test.com', '$2y$10$CxtVHMVmQrVyATuhnjfuK.nYTUaBWevDGylYbQ7/dBP5ALNRfVm.a', 'Admin User', 'admin');

-- Delivery (password: delivery123)
INSERT INTO users (email, password, name, role, phone) VALUES 
('delivery@test.com', '$2y$10$x5QEgFzxMUQuczfF3cwrEu9.JtTvQyLfoolGptNitPUxbNddIjalG', 'Delivery Person', 'delivery', '9876543210');
```

**Note**: Use the registration form in the app to create users with properly hashed passwords, or use bcrypt to hash passwords manually.

---

## 🔐 Test Accounts

After registering through the app, you can use:

### Customer Account
- Email: customer@test.com
- Password: customer123
- Features: Browse, cart, wishlist, orders

### Admin Account
- Email: admin@test.com
- Password: admin123
- Features: Product management, order management, assign delivery

### Delivery Account
- Email: delivery@test.com
- Password: delivery123
- Features: View assigned orders, update delivery status

---

## 🛠️ API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user

### Products
- `GET /api/products` - Get all products (with filters)
- `GET /api/products/:id` - Get single product
- `POST /api/products` - Create product (Admin)
- `PUT /api/products/:id` - Update product (Admin)
- `DELETE /api/products/:id` - Delete product (Admin)

### Categories
- `GET /api/categories` - Get all categories
- `POST /api/categories` - Create category (Admin)

### Orders
- `POST /api/orders` - Place order (Customer)
- `GET /api/orders` - Get user orders (Customer)
- `GET /api/admin/orders` - Get all orders (Admin)
- `PUT /api/admin/orders/:id/assign` - Assign delivery (Admin)
- `GET /api/delivery/orders` - Get assigned orders (Delivery)
- `PUT /api/delivery/orders/:id/status` - Update status (Delivery)

### Wishlist
- `GET /api/wishlist` - Get user wishlist
- `POST /api/wishlist` - Add to wishlist
- `DELETE /api/wishlist/:productId` - Remove from wishlist

---

## 🔄 Workflow

### Customer Flow:
1. Register/Login as customer
2. Browse products by category
3. Add products to cart
4. Save favorites to wishlist
5. Checkout and place order
6. Track order status

### Admin Flow:
1. Login as admin
2. Add/Edit/Delete products
3. View all customer orders
4. Assign delivery personnel to orders

### Delivery Flow:
1. Login as delivery person
2. View assigned deliveries
3. Update order status (shipped/delivered)

---

## 🐛 Troubleshooting

### CORS Error
If you get CORS errors, ensure your backend has:
```javascript
app.use(cors());
```

### MySQL Connection Failed
- Check MySQL is running: `sudo service mysql status`
- Verify credentials in `.env` file
- Ensure database exists: `CREATE DATABASE ecommerce_db;`

### JWT Token Issues
- Clear localStorage: `localStorage.clear()`
- Re-login with correct credentials

### Port Already in Use
```bash
# Kill process on port 5000
lsof -ti:5000 | xargs kill -9

# Or change port in .env file
PORT=5001
```

---

## 📦 Project Structure

```
ecommerce-project/
├── backend/
│   ├── server.js
│   ├── package.json
│   ├── .env
│   └── node_modules/
└── frontend/
    ├── src/
    │   ├── App.js
    │   └── ...
    ├── package.json
    └── node_modules/
```

---

## 🎉 Success!

You now have a fully functional e-commerce application with:
- ✅ MySQL database integration
- ✅ JWT authentication
- ✅ Three user roles (Customer, Admin, Delivery)
- ✅ Complete CRUD operations
- ✅ Cart and wishlist functionality
- ✅ Order management system
- ✅ Delivery tracking

Happy coding! 🚀
