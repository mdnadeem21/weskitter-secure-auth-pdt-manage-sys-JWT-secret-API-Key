require('dotenv').config()
const dns = require("node:dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]); 
const express=require("express")
const cors=require('cors')
const path=require('path')
const cookieParser=require('cookie-parser')
const connectDB=require("./app/config/db")
// const userRoute=require("./app/routes/user.route")
// const productRoute=require("./app/routes/product.route")


connectDB()
const app=express();

//static folder
app.use(express.static('public'))
app.use('uploads',express.static(path.join(__dirname,'/uploads')))
app.use('/uploads',express.static('uploads'))

app.use(cookieParser())
//middleware
app.use(express.json());
app.use(express.urlencoded({extended:false}))

app.get('/',(req,res) => {
    res.send("Welcome to auth product manage app with secret api key... ")
})
// app.use("/api/auth",)
// app.use("/api/pdt",)


const PORT=process.env.PORT


app.listen(PORT,(error)=>{
    if(error){
        console.log(error);
    }else{
        console.log("server is running on port ",`http://localhost:${PORT}`);
    }
})