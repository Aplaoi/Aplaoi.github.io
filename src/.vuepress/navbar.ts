import {navbar} from "vuepress-theme-hope";

export default navbar([
    "/",
    {
        text: "技术博客",
        icon: "code",
        link: "/posts/",
    },
    {
        text: "复习资料",
        link: "/resources/",
        icon: "note-sticky"
    }, {
        text: "科研前沿",
        link: "/science/",
        icon: "flask",
    },
    {
        text: "小镇演示",
        icon: "person-walking",
        link: "https://aplaoi.github.io/smallville/",
    }

    // "/demo/",
    // {
    //   text: "博文",
    //   icon: "pen-to-square",
    //   prefix: "/posts/",
    //   children: [
    //     {
    //       text: "苹果",
    //       icon: "pen-to-square",
    //       prefix: "apple/",
    //       children: [
    //         { text: "苹果1", icon: "pen-to-square", link: "1" },
    //         { text: "苹果2", icon: "pen-to-square", link: "2" },
    //         "3",
    //         "4",
    //       ],
    //     },
    //     {
    //       text: "香蕉",
    //       icon: "pen-to-square",
    //       prefix: "banana/",
    //       children: [
    //         {
    //           text: "香蕉 1",
    //           icon: "pen-to-square",
    //           link: "1",
    //         },
    //         {
    //           text: "香蕉 2",
    //           icon: "pen-to-square",
    //           link: "2",
    //         },
    //         "3",
    //         "4",
    //       ],
    //     },
    //     { text: "樱桃", icon: "pen-to-square", link: "cherry" },
    //     { text: "火龙果", icon: "pen-to-square", link: "dragonfruit" },
    //     "tomato",
    //     "strawberry",
    //   ],
    // },
    // {
    //   text: "V2 文档",
    //   icon: "book",
    //   link: "https://theme-hope.vuejs.press/zh/",
    // },
]);
