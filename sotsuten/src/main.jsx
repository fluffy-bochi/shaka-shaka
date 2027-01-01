import React from 'react';
import { createRoot } from 'react-dom/client';
import PetCursor from './PetCursor';
import Interactive from './Interactive';
import PostForm from './PostForm';
import { CARD_URL } from './craneResult';
import './app.css';

// /?post はスマホの投稿画面（展示のQRコードから開く）
const isPost = new URLSearchParams(location.search).has('post');
// /?card=… は前のQRコード。記念写真のページ（ほどふぉのサイト）へ送る
const card = new URLSearchParams(location.search).get('card');
if (card) location.replace(CARD_URL + location.search);
if (isPost || card) document.body.classList.add('post-page');
createRoot(document.getElementById('root')).render(card ? null : isPost ? <PostForm /> : <><Interactive /><PetCursor /></>); // 展示: カーソルの場所の輪・やるきーぬをなでる
