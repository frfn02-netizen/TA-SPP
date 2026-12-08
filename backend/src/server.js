require ("dotenv").config({ quiet: true });

const app = require ("./app")
const config = require ("./config")
const PORT = config.port;

app.listen (PORT, ()=>{
    console.log(`server berjalan di port ${PORT}`)
})
