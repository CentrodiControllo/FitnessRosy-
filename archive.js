import { createStore, get as read, set as write, update as modify } from "idb-keyval";
const store = createStore("fitnessrosy-v1","records");
export const get = key => read(key,store);
export const set = (key,value) => write(key,value,store);
export const update = (key,fn) => modify(key,fn,store);
