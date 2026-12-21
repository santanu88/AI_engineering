import express from "express"
import dotenv from "dotenv"
import { GoogleGenAI } from "@google/genai";
import { ChatGoogle } from "@langchain/google";

const app = express()
dotenv.config()

const port = process.env.PORT || 5000


app.use(express.json())

// streaming
// const main=async ()=>{
//     const responseStream=await ai.models.generateContentStream({
//         model:"gemini-2.5-flash",
//         contents:"what is js"
//     })

//     for await (const chunk of responseStream) {
//         console.log(chunk.text)
//     }
// }

// main()

//by default
// const main=async ()=>{
//     const response=await ai.models.generateContent({
//         model:"gemini-2.5-flash",
//         contents:"what is js"
//     })

//     console.log(response.text)
// }

// main()

// const ai= new GoogleGenAI({
//     apiKey:process.env.GEMINI_API_KEY
// })

// chat interface

// app.post("/chat",async (req,res)=>{
//     const {prompt}=req.body
//     const result=await ai.models.generateContent({
//         model:"gemini-3.5-flash",
//         contents:prompt
//     })

//     return res.json(result.text)

// })

//langchain

app.post("/chat",async (req,res)=>{
    const {prompt}=req.body
    const ai = new ChatGoogle({
        model:"Gemini-3.5-Flash",
        temperature:0,
        maxOutputTokens:100,
    })


    const result = await ai.invoke([
        {
            role:"system",
            content:"you are jarvis and my personal assistant"
        },
        {
            role:"human",
            content:prompt
        }
    ])
    return res.json(result.content)
})


app.listen(port, () => {
    console.log("server started at ", port)
})