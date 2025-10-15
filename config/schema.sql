CREATE DATABASE IF NOT EXISTS waste_management;
USE waste_management;

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(255) PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    role ENUM('user', 'admin') DEFAULT 'user',
    points INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS waste_reports (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(255),
    location VARCHAR(255) NOT NULL,
    image_url VARCHAR(255) NOT NULL,
    waste_type VARCHAR(100),
    estimated_amount VARCHAR(50),
    status ENUM('pending', 'verified', 'collected') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS waste_collections (
    id INT AUTO_INCREMENT PRIMARY KEY,
    report_id INT,
    collector_id VARCHAR(255),
    proof_image_url VARCHAR(255),
    status ENUM('pending', 'verified') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (report_id) REFERENCES waste_reports(id),
    FOREIGN KEY (collector_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS rewards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(255),
    points INT NOT NULL,
    type ENUM('earned', 'redeemed') NOT NULL,
    description VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS reward_config (
    id INT AUTO_INCREMENT PRIMARY KEY,
    report_points INT DEFAULT 10,
    collection_points INT DEFAULT 50,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Insert default reward configuration if not exists
INSERT INTO reward_config (report_points, collection_points)
SELECT 10, 50
WHERE NOT EXISTS (SELECT 1 FROM reward_config); 