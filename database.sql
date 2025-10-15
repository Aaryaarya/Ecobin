-- Create the database
CREATE DATABASE IF NOT EXISTS ecobin;
USE ecobin;

-- Create users table
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('user', 'admin') DEFAULT 'user',
    points INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Insert initial admin user
INSERT INTO users (email, password, role, points) VALUES 
('aryashree2004@gmail.com', '$2b$10$YOUR_HASHED_PASSWORD', 'admin', 0); 