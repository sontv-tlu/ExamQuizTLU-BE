const app = require('./app');
const connectDB = require('./config/database');
const { port } = require('./config/env');

connectDB();

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
