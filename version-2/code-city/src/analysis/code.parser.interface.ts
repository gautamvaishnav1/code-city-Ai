import  type{ FileGraph } from "./types.js";


export interface CodeParser{
    parse(root:String,files:string[]):Promise<FileGraph[]>
}

export const CODE_PARSER = Symbol('CODE_PARSER')