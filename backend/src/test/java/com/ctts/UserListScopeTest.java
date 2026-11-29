package com.ctts;

import com.ctts.entity.User;
import com.ctts.mapper.UserMapper;
import com.ctts.util.JwtUtil;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * {@code GET /users} 的可见范围。
 *
 * <p>这条规则是 P4 前端阶段暴露出来的：成员管理的写接口只放行教师
 * （{@code @RequireRole({2})}），但用户列表原先只放行管理员。
 * 于是管理员能看学生名单却加不了人，教师能加人却看不到名单——
 * <b>没有任何一个角色能把成员管理从头做完</b>。放开给教师是这个功能的必要前提。
 *
 * <p>放开的同时必须收窄：教师只能看学生。教师名单、管理员名单仍属管理面数据，
 * 教师传 {@code ?role=2} 必须 403，而不是"反正传了就按你的来"。
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class UserListScopeTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserMapper userMapper;

    @Autowired
    private JwtUtil jwtUtil;

    private final ObjectMapper objectMapper = new ObjectMapper();

    private Long teacherId;
    private Long adminId;
    private Long studentId;

    @BeforeEach
    void 准备三种角色() {
        teacherId = 新建用户("zz_scope_teacher", 2);
        adminId = 新建用户("zz_scope_admin", 3);
        studentId = 新建用户("zz_scope_student", 1);
    }

    @Test
    @DisplayName("教师查用户列表 → 200，且返回的每一条都是学生")
    void teacherSeesStudentsOnly() throws Exception {
        String body = mockMvc.perform(get("/users")
                        .header("Authorization", "Bearer " + token(teacherId, 2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200))
                .andReturn().getResponse().getContentAsString();

        JsonNode data = objectMapper.readTree(body).get("data");
        assertTrue(data.isArray() && data.size() > 0, "教师应能拿到学生名单，实际返回为空");
        for (JsonNode node : data) {
            assertEquals(1, node.get("role").asInt(),
                    "教师列表里混入了非学生账号：" + node.get("username").asText());
        }
    }

    @Test
    @DisplayName("教师显式传 ?role=2 想查教师名单 → 403")
    void teacherCannotSeeTeachers() throws Exception {
        mockMvc.perform(get("/users").param("role", "2")
                        .header("Authorization", "Bearer " + token(teacherId, 2)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(403))
                .andExpect(jsonPath("$.message").value("教师只能查看学生名单"));
    }

    @Test
    @DisplayName("管理员查教师名单 → 200，原有能力不回退")
    void adminStillSeesEverything() throws Exception {
        mockMvc.perform(get("/users").param("role", "2")
                        .header("Authorization", "Bearer " + token(adminId, 3)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].role").value(2));
    }

    @Test
    @DisplayName("学生查用户列表 → 403")
    void studentStillForbidden() throws Exception {
        mockMvc.perform(get("/users")
                        .header("Authorization", "Bearer " + token(studentId, 1)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(403));
    }

    private String token(Long userId, Integer role) {
        return jwtUtil.generate(userId, role);
    }

    private Long 新建用户(String username, Integer role) {
        User u = new User();
        u.setUsername(username);
        // 这些账号只用来签 token，不参与登录，密码哈希给个占位值即可
        u.setPassword("$2a$10$placeholderplaceholderplaceholderplaceholderplaceholder");
        u.setRealName("可见范围测试");
        u.setRole(role);
        userMapper.insert(u);
        return u.getId();
    }
}
